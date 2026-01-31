locals {
  name_prefix = "cloudcanvas-${var.environment}"
  common_tags = {
    Project     = "CloudCanvas"
    Environment = var.environment
  }

  static_site_domain = "${var.app_subdomain}.${var.root_domain_name}"
  static_site_bucket = format("%s-%s", replace(local.static_site_domain, ".", "-"), var.account_id)

  drawings_bucket = "${local.name_prefix}-drawings-${var.account_id}"
  assets_bucket   = "${local.name_prefix}-assets-${var.account_id}"

  api_domain = "${var.api_subdomain}.${var.root_domain_name}"
}
