terraform {
  required_version = ">= 1.6"
  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 5.0"
    }
    random = {
      source  = "hashicorp/random"
      version = "~> 3.6"
    }
  }
}

provider "aws" {
  region = var.aws_region
}

data "aws_caller_identity" "current" {}

# ---------------------------------------------------------------------------
# 1. Secrets injected into the Fargate task as environment variables.
#    - var.secret_arn: created by you, holds APP_SECRET, CORS_ORIGINS, ...
#    - DATABASE_URL: created here, because only Terraform knows the RDS address.
#    ECS reads both at task start. Your own secret's values never enter the
#    Terraform state; the generated database password does, so keep state private.
# ---------------------------------------------------------------------------
resource "random_password" "db" {
  length  = 32
  special = false # keeps the password safe to embed in a URL
}

resource "aws_secretsmanager_secret" "database_url" {
  name_prefix = "mylife-database-url-"
  description = "PostgreSQL connection string for MyLife (managed by Terraform)"
}

resource "aws_secretsmanager_secret_version" "database_url" {
  secret_id     = aws_secretsmanager_secret.database_url.id
  secret_string = "postgresql://${aws_db_instance.app.username}:${random_password.db.result}@${aws_db_instance.app.address}:${aws_db_instance.app.port}/${aws_db_instance.app.db_name}?sslmode=require"
}

# ---------------------------------------------------------------------------
# 2. A dedicated VPC so the app never depends on your default network.
# ---------------------------------------------------------------------------
module "vpc" {
  source  = "terraform-aws-modules/vpc/aws"
  version = "5.21.0"

  name                 = "mylife-vpc"
  cidr                 = "10.42.0.0/16"
  azs                  = ["${var.aws_region}a", "${var.aws_region}b"]
  public_subnets       = ["10.42.1.0/24", "10.42.2.0/24"]
  private_subnets      = ["10.42.3.0/24", "10.42.4.0/24"]
  enable_nat_gateway   = true
  single_nat_gateway   = true
  enable_dns_hostnames = true
  enable_dns_support   = true
}

# ---------------------------------------------------------------------------
# 3. Security groups: web only reaches the ALB; the app reaches only the DB.
# ---------------------------------------------------------------------------
resource "aws_security_group" "alb" {
  name        = "mylife-alb-sg"
  description = "Internet-facing load balancer"
  vpc_id      = module.vpc.vpc_id

  ingress {
    from_port   = 80
    to_port     = 80
    protocol    = "tcp"
    cidr_blocks = ["0.0.0.0/0"]
  }
  ingress {
    from_port   = 443
    to_port     = 443
    protocol    = "tcp"
    cidr_blocks = ["0.0.0.0/0"]
  }
  egress {
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = ["0.0.0.0/0"]
  }
}

resource "aws_security_group" "ecs" {
  name        = "mylife-ecs-sg"
  description = "Fargate tasks"
  vpc_id      = module.vpc.vpc_id

  ingress {
    from_port       = 8000
    to_port         = 8000
    protocol        = "tcp"
    security_groups = [aws_security_group.alb.id]
  }
  egress {
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = ["0.0.0.0/0"]
  }
}

resource "aws_security_group" "rds" {
  name        = "mylife-rds-sg"
  description = "RDS access from Fargate only"
  vpc_id      = module.vpc.vpc_id

  ingress {
    from_port       = 5432
    to_port         = 5432
    protocol        = "tcp"
    security_groups = [aws_security_group.ecs.id]
  }
}

# ---------------------------------------------------------------------------
# 3b. PostgreSQL in the private subnets, reachable only from the Fargate tasks.
# ---------------------------------------------------------------------------
resource "aws_db_subnet_group" "app" {
  name       = "mylife-db"
  subnet_ids = module.vpc.private_subnets
}

resource "aws_db_instance" "app" {
  identifier     = "mylife-db"
  engine         = "postgres"
  engine_version = "16"
  instance_class = var.db_instance_class

  db_name  = "mylife"
  username = "mylifeapp"
  password = random_password.db.result
  port     = 5432

  allocated_storage = 20
  storage_type      = "gp3"
  storage_encrypted = true

  db_subnet_group_name   = aws_db_subnet_group.app.name
  vpc_security_group_ids = [aws_security_group.rds.id]
  publicly_accessible    = false

  backup_retention_period   = 7
  deletion_protection       = var.db_deletion_protection
  skip_final_snapshot       = false
  final_snapshot_identifier = "mylife-db-final"
}

# ---------------------------------------------------------------------------
# 4. SSL certificate (validated via DNS through Route 53).
# ---------------------------------------------------------------------------
resource "aws_acm_certificate" "cert" {
  domain_name       = var.domain_name
  validation_method = "DNS"

  lifecycle {
    create_before_destroy = true
  }
}

# ---------------------------------------------------------------------------
# 5. Application Load Balancer with HTTPS + HTTP→HTTPS redirect.
# ---------------------------------------------------------------------------
resource "aws_lb" "app" {
  name               = "mylife-alb"
  internal           = false
  load_balancer_type = "application"
  security_groups    = [aws_security_group.alb.id]
  subnets            = module.vpc.public_subnets

  drop_invalid_header_fields = true
}

resource "aws_lb_target_group" "app" {
  name        = "mylife-tg"
  port        = 8000
  protocol    = "HTTP"
  target_type = "ip"
  vpc_id      = module.vpc.vpc_id

  health_check {
    path                = "/health"
    interval            = 30
    timeout             = 5
    healthy_threshold   = 2
    unhealthy_threshold = 3
    matcher             = "200"
  }
}

resource "aws_lb_listener" "https" {
  load_balancer_arn = aws_lb.app.arn
  port              = 443
  protocol          = "HTTPS"
  ssl_policy        = "ELBSecurityPolicy-TLS13-1-2-2021-06"
  certificate_arn   = aws_acm_certificate_validation.cert.certificate_arn # waits until issued

  default_action {
    type             = "forward"
    target_group_arn = aws_lb_target_group.app.arn
  }
}

resource "aws_lb_listener" "http" {
  load_balancer_arn = aws_lb.app.arn
  port              = 80
  protocol          = "HTTP"

  default_action {
    type = "redirect"
    redirect {
      protocol    = "HTTPS"
      port        = "443"
      status_code = "HTTP_301"
    }
  }
}

# ---------------------------------------------------------------------------
# 6. ECS: cluster, task definition (image + secret env vars), and the service.
# ---------------------------------------------------------------------------
resource "aws_ecs_cluster" "app" {
  name = "mylife-cluster"
}

resource "aws_cloudwatch_log_group" "ecs" {
  name              = "/ecs/mylife"
  retention_in_days = 30
}

locals {
  ecs_assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect    = "Allow"
      Principal = { Service = "ecs-tasks.amazonaws.com" }
      Action    = "sts:AssumeRole"
    }]
  })
}

# Used by ECS itself to pull the image, read secrets and write logs.
resource "aws_iam_role" "ecs_task_execution" {
  name               = "mylife-ecs-exec"
  assume_role_policy = local.ecs_assume_role_policy
}

# Used by the application code. It calls no AWS APIs, so it has no permissions.
resource "aws_iam_role" "ecs_task" {
  name               = "mylife-ecs-task"
  assume_role_policy = local.ecs_assume_role_policy
}

resource "aws_iam_role_policy" "ecs_task_execution" {
  name = "mylife-ecs-exec-policy"
  role = aws_iam_role.ecs_task_execution.id

  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Effect   = "Allow"
        Action   = ["logs:CreateLogStream", "logs:PutLogEvents"]
        Resource = "${aws_cloudwatch_log_group.ecs.arn}:*"
      },
      {
        # Secrets using the default aws/secretsmanager key need no KMS grant.
        Effect   = "Allow"
        Action   = ["secretsmanager:GetSecretValue"]
        Resource = [var.secret_arn, aws_secretsmanager_secret.database_url.arn]
      },
      {
        Effect   = "Allow"
        Action   = ["ecr:GetAuthorizationToken"] # does not support resource scoping
        Resource = "*"
      },
      {
        Effect = "Allow"
        Action = [
          "ecr:BatchCheckLayerAvailability",
          "ecr:BatchGetImage",
          "ecr:GetDownloadUrlForLayer"
        ]
        Resource = "arn:aws:ecr:${var.aws_region}:${data.aws_caller_identity.current.account_id}:repository/*"
      }
    ]
  })
}

resource "aws_ecs_task_definition" "app" {
  family                   = "mylife-task"
  network_mode             = "awsvpc"
  requires_compatibilities = ["FARGATE"]
  cpu                      = var.cpu
  memory                   = var.memory
  execution_role_arn       = aws_iam_role.ecs_task_execution.arn
  task_role_arn            = aws_iam_role.ecs_task.arn
  container_definitions = jsonencode([{
    name      = "mylife"
    image     = var.image_uri
    essential = true
    portMappings = [
      { containerPort = 8000, protocol = "tcp" }
    ]
    environment = [
      { name = "FRONTEND_DIST", value = "/app/frontend/dist" },
      { name = "PORT", value = "8000" }
    ]
    secrets = concat(
      [{ name = "DATABASE_URL", valueFrom = aws_secretsmanager_secret.database_url.arn }],
      [for key in var.app_secret_keys : { name = key, valueFrom = "${var.secret_arn}:${key}::" }]
    )
    logConfiguration = {
      logDriver = "awslogs"
      options = {
        awslogs-group         = aws_cloudwatch_log_group.ecs.name
        awslogs-region        = var.aws_region
        awslogs-stream-prefix = "ecs"
      }
    }
    healthCheck = {
      # python:3.12-slim has no curl, so use the interpreter that is already there.
      command     = ["CMD", "python", "-c", "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/health', timeout=4)"]
      interval    = 30
      timeout     = 5
      retries     = 3
      startPeriod = 20
    }
  }])
}

resource "aws_ecs_service" "app" {
  name            = "mylife-service"
  cluster         = aws_ecs_cluster.app.id
  task_definition = aws_ecs_task_definition.app.arn
  launch_type     = "FARGATE"
  desired_count   = var.desired_count

  health_check_grace_period_seconds = 60

  deployment_circuit_breaker {
    enable   = true
    rollback = true
  }

  load_balancer {
    target_group_arn = aws_lb_target_group.app.arn
    container_name   = "mylife"
    container_port   = 8000
  }

  network_configuration {
    subnets          = module.vpc.private_subnets
    security_groups  = [aws_security_group.ecs.id]
    assign_public_ip = false
  }

  # ECS rejects a target group that has no listener yet, and tasks cannot start
  # before the connection string and the permission to read it exist.
  depends_on = [
    aws_lb_listener.https,
    aws_secretsmanager_secret_version.database_url,
    aws_iam_role_policy.ecs_task_execution,
  ]
}

# ---------------------------------------------------------------------------
# 7. Route 53: validate the cert + point your domain at the ALB.
# ---------------------------------------------------------------------------
resource "aws_route53_record" "cert_validation" {
  for_each = {
    for dvo in aws_acm_certificate.cert.domain_validation_options : dvo.resource_record_name => dvo
  }

  zone_id = var.hosted_zone_id
  name    = each.value.resource_record_name
  type    = each.value.resource_record_type
  records = [each.value.resource_record_value]
  ttl     = 60
}

resource "aws_acm_certificate_validation" "cert" {
  certificate_arn         = aws_acm_certificate.cert.arn
  validation_record_fqdns = [for r in aws_route53_record.cert_validation : r.fqdn]
}

resource "aws_route53_record" "app_alias" {
  zone_id = var.hosted_zone_id
  name    = var.domain_name
  type    = "A"

  alias {
    name                   = aws_lb.app.dns_name
    zone_id                = aws_lb.app.zone_id
    evaluate_target_health = false
  }
}
