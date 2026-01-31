variable "account_id" {
  type = string
}

variable "environment" {
  type = string
}

variable "root_domain_name" {
  type = string
}

variable "app_subdomain" {
  type = string
}

variable "api_subdomain" {
  type = string
}

variable "cognito_domain_prefix" {
  type = string
}

variable "google_oauth_client_id" {
  type      = string
  sensitive = true
}

variable "google_oauth_client_secret" {
  type      = string
  sensitive = true
}

variable "frontend_callback_urls" {
  type = list(string)
}

variable "frontend_logout_urls" {
  type = list(string)
}

variable "cors_allowed_origins" {
  type = list(string)
}

variable "lambda_timeout" {
  type = number
}

variable "lambda_memory_size" {
  type = number
}
