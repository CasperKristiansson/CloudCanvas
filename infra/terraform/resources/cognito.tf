resource "aws_cognito_user_pool" "main" {
  name                     = "${local.name_prefix}-user-pool"
  auto_verified_attributes = ["email"]
  username_attributes      = ["email"]

  tags = merge(local.common_tags, {
    Name = "${local.name_prefix}-user-pool"
  })
}

locals {
  cognito_custom_domain = "auth.${local.static_site_domain}"
}

resource "aws_cognito_identity_provider" "google" {
  user_pool_id  = aws_cognito_user_pool.main.id
  provider_name = "Google"
  provider_type = "Google"

  provider_details = {
    authorize_scopes = "openid email profile"
    client_id        = var.google_oauth_client_id
    client_secret    = var.google_oauth_client_secret
  }

  attribute_mapping = {
    email       = "email"
    given_name  = "given_name"
    family_name = "family_name"
    picture     = "picture"
  }
}

resource "aws_cognito_user_pool_client" "web" {
  name                                 = "${local.name_prefix}-web"
  user_pool_id                         = aws_cognito_user_pool.main.id
  generate_secret                      = false
  allowed_oauth_flows_user_pool_client = true
  allowed_oauth_flows                  = ["code"]
  allowed_oauth_scopes                 = ["openid", "email", "profile"]
  supported_identity_providers         = [aws_cognito_identity_provider.google.provider_name]
  callback_urls                        = var.frontend_callback_urls
  logout_urls                          = var.frontend_logout_urls
  prevent_user_existence_errors        = "ENABLED"

  explicit_auth_flows = [
    "ALLOW_REFRESH_TOKEN_AUTH",
    "ALLOW_USER_SRP_AUTH",
    "ALLOW_USER_PASSWORD_AUTH"
  ]
}

resource "aws_acm_certificate" "cognito_custom_domain" {
  provider          = aws.us_east_1
  domain_name       = local.cognito_custom_domain
  validation_method = "DNS"

  tags = merge(local.common_tags, {
    Name = "${local.name_prefix}-cognito-custom-domain-cert"
  })
}

resource "aws_route53_record" "cognito_custom_domain_validation" {
  for_each = {
    for option in aws_acm_certificate.cognito_custom_domain.domain_validation_options : option.domain_name => {
      name   = option.resource_record_name
      type   = option.resource_record_type
      record = option.resource_record_value
    }
  }

  name    = each.value.name
  type    = each.value.type
  zone_id = data.aws_route53_zone.root.zone_id
  ttl     = 300
  records = [each.value.record]
}

resource "aws_acm_certificate_validation" "cognito_custom_domain" {
  provider                = aws.us_east_1
  certificate_arn         = aws_acm_certificate.cognito_custom_domain.arn
  validation_record_fqdns = [for record in aws_route53_record.cognito_custom_domain_validation : record.fqdn]
}

resource "aws_cognito_user_pool_domain" "main" {
  domain          = local.cognito_custom_domain
  certificate_arn = aws_acm_certificate.cognito_custom_domain.arn
  user_pool_id    = aws_cognito_user_pool.main.id

  depends_on = [aws_acm_certificate_validation.cognito_custom_domain]
}

resource "aws_route53_record" "cognito_custom_domain" {
  zone_id = data.aws_route53_zone.root.zone_id
  name    = local.cognito_custom_domain
  type    = "CNAME"
  ttl     = 300
  records = [aws_cognito_user_pool_domain.main.cloudfront_distribution]

  depends_on = [aws_cognito_user_pool_domain.main]
}
