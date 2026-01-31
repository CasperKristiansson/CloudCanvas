output "static_site_domain" {
  value = module.resources.static_site_domain
}

output "app_url" {
  value = module.resources.app_url
}

output "static_site_bucket" {
  value = module.resources.static_site_bucket
}

output "cloudfront_distribution_id" {
  value = module.resources.cloudfront_distribution_id
}

output "cloudfront_domain_name" {
  value = module.resources.cloudfront_domain_name
}

output "api_base_url" {
  value = module.resources.api_base_url
}

output "dynamodb_table_name" {
  value = module.resources.dynamodb_table_name
}

output "drawings_bucket" {
  value = module.resources.drawings_bucket
}

output "assets_bucket" {
  value = module.resources.assets_bucket
}

output "cognito_user_pool_id" {
  value = module.resources.cognito_user_pool_id
}

output "cognito_user_pool_client_id" {
  value = module.resources.cognito_user_pool_client_id
}

output "cognito_domain" {
  value = module.resources.cognito_domain
}
