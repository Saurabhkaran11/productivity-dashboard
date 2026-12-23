# Runs against a mocked AWS provider: no account, credentials or cost.
mock_provider "aws" {
  mock_data "aws_caller_identity" {
    defaults = { account_id = "123456789012" }
  }
  mock_resource "aws_acm_certificate" {
    defaults = {
      arn = "arn:aws:acm:us-east-1:123456789012:certificate/test"
      domain_validation_options = [{
        domain_name           = "mylife.example.com"
        resource_record_name  = "_x.mylife.example.com"
        resource_record_type  = "CNAME"
        resource_record_value = "_y.acm-validations.aws"
      }]
    }
  }
  mock_resource "aws_acm_certificate_validation" {
    defaults = { certificate_arn = "arn:aws:acm:us-east-1:123456789012:certificate/test" }
  }
  mock_resource "aws_lb" {
    defaults = { arn = "arn:aws:elasticloadbalancing:us-east-1:123456789012:loadbalancer/app/mylife-alb/1" }
  }
  mock_resource "aws_lb_target_group" {
    defaults = { arn = "arn:aws:elasticloadbalancing:us-east-1:123456789012:targetgroup/mylife-tg/1" }
  }
  mock_resource "aws_iam_role" {
    defaults = { arn = "arn:aws:iam::123456789012:role/mock" }
  }
  mock_resource "aws_cloudwatch_log_group" {
    defaults = { arn = "arn:aws:logs:us-east-1:123456789012:log-group:/ecs/mylife" }
  }
  mock_resource "aws_secretsmanager_secret" {
    defaults = { arn = "arn:aws:secretsmanager:us-east-1:123456789012:secret:mylife-database-url" }
  }
  mock_resource "aws_db_instance" {
    defaults = { address = "mylife-db.test.us-east-1.rds.amazonaws.com" }
  }
}

override_module {
  target = module.vpc
  outputs = {
    vpc_id          = "vpc-123"
    public_subnets  = ["subnet-pub1", "subnet-pub2"]
    private_subnets = ["subnet-priv1", "subnet-priv2"]
  }
}

variables {
  domain_name    = "mylife.example.com"
  hosted_zone_id = "Z0123456789EXAMPLE"
  image_uri      = "123456789012.dkr.ecr.us-east-1.amazonaws.com/mylife-dashboard:v1"
  secret_arn     = "arn:aws:secretsmanager:us-east-1:123456789012:secret:mylife-app-AbCdEf"
}

# The certificate's DNS records are only known once the certificate exists in
# the mock, so create it first.
run "certificate" {
  command = apply
  plan_options {
    target = [aws_acm_certificate.cert]
  }
}

run "stack" {
  command = apply

  assert {
    condition = (
      jsondecode(aws_ecs_task_definition.app.container_definitions)[0].portMappings[0].containerPort
      == one(aws_ecs_service.app.load_balancer).container_port
    )
    error_message = "The container must expose the port the load balancer targets."
  }

  assert {
    condition     = !strcontains(join(" ", jsondecode(aws_ecs_task_definition.app.container_definitions)[0].healthCheck.command), "curl")
    error_message = "The image has no curl, so the health check cannot use it."
  }

  assert {
    condition = contains(
      [for s in jsondecode(aws_ecs_task_definition.app.container_definitions)[0].secrets : s.valueFrom if s.name == "DATABASE_URL"],
      aws_secretsmanager_secret.database_url.arn
    )
    error_message = "DATABASE_URL must come from the Terraform-managed secret."
  }

  assert {
    condition     = strcontains(aws_secretsmanager_secret_version.database_url.secret_string, "@mylife-db.test.us-east-1.rds.amazonaws.com:5432/mylife")
    error_message = "DATABASE_URL must point at the RDS instance."
  }

  assert {
    condition     = !aws_db_instance.app.publicly_accessible && aws_db_instance.app.storage_encrypted
    error_message = "The database must be private and encrypted."
  }
}
