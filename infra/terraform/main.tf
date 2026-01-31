module "resources" {
  source = "./resources"

  account_id             = var.account_id
  environment            = terraform.workspace
  root_domain_name       = var.root_domain_name
  app_subdomain          = var.app_subdomain
  api_subdomain          = var.api_subdomain
  cognito_domain_prefix  = var.cognito_domain_prefix
  google_oauth_client_id = var.google_oauth_client_id
  google_oauth_client_secret = var.google_oauth_client_secret
  frontend_callback_urls = var.frontend_callback_urls
  frontend_logout_urls   = var.frontend_logout_urls
  cors_allowed_origins   = var.cors_allowed_origins
  lambda_timeout         = var.lambda_timeout
  lambda_memory_size     = var.lambda_memory_size

  providers = {
    aws           = aws
    aws.us_east_1 = aws.us_east_1
  }
}
