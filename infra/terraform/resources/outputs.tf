output "static_site_domain" {
  value = local.static_site_domain
}

output "app_url" {
  value = "https://${local.static_site_domain}"
}

output "static_site_bucket" {
  value = aws_s3_bucket.static_site.bucket
}

output "cloudfront_distribution_id" {
  value = aws_cloudfront_distribution.static_site.id
}

output "cloudfront_domain_name" {
  value = aws_cloudfront_distribution.static_site.domain_name
}

output "api_base_url" {
  value = aws_apigatewayv2_api.http.api_endpoint
}

output "dynamodb_table_name" {
  value = aws_dynamodb_table.cloud.name
}

output "drawings_bucket" {
  value = aws_s3_bucket.drawings.bucket
}

output "assets_bucket" {
  value = aws_s3_bucket.assets.bucket
}

output "cognito_user_pool_id" {
  value = aws_cognito_user_pool.main.id
}

output "cognito_user_pool_client_id" {
  value = aws_cognito_user_pool_client.web.id
}

output "cognito_domain" {
  value = aws_cognito_user_pool_domain.main.domain
}
