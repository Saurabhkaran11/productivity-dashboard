output "app_url" {
  description = "Public address of the app"
  value       = "https://${var.domain_name}"
}

output "alb_dns_name" {
  description = "Load balancer hostname, useful before DNS resolves"
  value       = aws_lb.app.dns_name
}

output "database_address" {
  description = "Private RDS hostname (reachable only from inside the VPC)"
  value       = aws_db_instance.app.address
}
