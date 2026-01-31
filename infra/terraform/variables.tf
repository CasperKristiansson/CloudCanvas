variable "aws_profile" {
  description = "AWS CLI profile name"
  type        = string
  default     = "Personal"
}

variable "account_id" {
  description = "AWS account ID"
  type        = string
}

variable "root_domain_name" {
  description = "Root Route53 hosted zone domain"
  type        = string
  default     = "casperkristiansson.com"
}

variable "app_subdomain" {
  description = "Subdomain for the static site"
  type        = string
  default     = "cloudcanvas"
}

variable "api_subdomain" {
  description = "Subdomain for the API (if using custom domain)"
  type        = string
  default     = "cloudcanvas-api"
}

variable "cognito_domain_prefix" {
  description = "Cognito hosted UI domain prefix"
  type        = string
  default     = "cloudcanvas"
}

variable "google_oauth_client_id" {
  description = "Google OAuth client ID for Cognito"
  type        = string
  sensitive   = true
}

variable "google_oauth_client_secret" {
  description = "Google OAuth client secret for Cognito"
  type        = string
  sensitive   = true
}

variable "frontend_callback_urls" {
  description = "Allowed OAuth callback URLs"
  type        = list(string)
}

variable "frontend_logout_urls" {
  description = "Allowed OAuth logout URLs"
  type        = list(string)
}

variable "cors_allowed_origins" {
  description = "CORS allowed origins for the API"
  type        = list(string)
}

variable "lambda_timeout" {
  description = "Lambda timeout in seconds"
  type        = number
  default     = 30
}

variable "lambda_memory_size" {
  description = "Lambda memory size in MB"
  type        = number
  default     = 512
}
