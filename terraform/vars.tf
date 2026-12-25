## Variables for the AWS production deployment.
##
## Copy `terraform.tfvars.example` to `terraform.tfvars` and fill in your own
## values. Full steps are in the README under "Option C".

variable "aws_region" {
  description = "AWS region to deploy into"
  type        = string
  default     = "us-east-1"
}

variable "domain_name" {
  description = "Fully-qualified domain name, e.g. mylife.example.com"
  type        = string
}

variable "image_uri" {
  description = "Full ECR image URI, e.g. 123456789012.dkr.ecr.us-east-1.amazonaws.com/mylife-dashboard:latest"
  type        = string
}

variable "secret_arn" {
  description = "ARN of the Secrets Manager secret (same region) that holds the keys in app_secret_keys"
  type        = string
}

variable "app_secret_keys" {
  description = "JSON keys to inject from secret_arn. Every key listed must exist in the secret or tasks will not start. Optional extras: ADMIN_EMAILS, ALLOWED_DOMAIN, CRON_SECRET, ENCRYPTION_KEY, MAIL_HOST, MAIL_PORT, MAIL_USER, MAIL_PASSWORD, MAIL_FROM, GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, GOOGLE_REDIRECT_URI."
  type        = list(string)
  default     = ["APP_SECRET", "CORS_ORIGINS", "FRONTEND_URL"]
}

variable "hosted_zone_id" {
  description = "Route 53 hosted zone ID for domain_name (e.g. ZXXXXXXXXXXXX)"
  type        = string
}

variable "db_instance_class" {
  description = "RDS instance class"
  type        = string
  default     = "db.t3.micro"
}

variable "db_deletion_protection" {
  description = "Block deletion of the database. Set to false and apply before running terraform destroy."
  type        = bool
  default     = true
}

variable "cpu" {
  description = "Fargate CPU units (1 vCPU = 1024)"
  type        = string
  default     = "512"
}

variable "memory" {
  description = "Fargate memory in MB"
  type        = string
  default     = "1024"
}

variable "desired_count" {
  description = "Number of Fargate tasks. Keep at 1: every task runs the report scheduler, so more tasks can send duplicate emails."
  type        = number
  default     = 1
}
