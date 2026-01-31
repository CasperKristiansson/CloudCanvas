# Infrastructure (Terraform)

This project deploys a static frontend (S3 + CloudFront) and a minimal AWS backend (Cognito + DynamoDB + S3 + API Gateway + Lambda) in `eu-north-1` with CloudFront/ACM in `us-east-1`.

## Prerequisites
- AWS account with Route53 hosted zone for your root domain.
- AWS CLI profile configured (default: `Personal`).
- Terraform >= 1.3.

## State backend
`infra/terraform/backend.tf` uses an S3 backend with a DynamoDB lock table. Create these once before running Terraform:
- S3 bucket: `cloudcanvas-terraform-state-bucket-dev`
- DynamoDB table: `cloudcanvas-terraform-state-lock-dev`

Update the names in `backend.tf` if you prefer different naming.

## Configure variables
Copy the example tfvars and fill in values:

```bash
cp infra/terraform/terraform.tfvars.example infra/terraform/terraform.tfvars
```

Required variables:
- `account_id`
- `root_domain_name`
- `google_oauth_client_id`
- `google_oauth_client_secret`
- `frontend_callback_urls`
- `frontend_logout_urls`
- `cors_allowed_origins`

## Deploy
```bash
cd apps/cloud-api
yarn build:lambda
cd -

cd infra/terraform
terraform init
terraform workspace new dev || terraform workspace select dev
terraform apply
```

## Destroy
```bash
cd infra/terraform
terraform destroy
```

## Outputs
Terraform outputs include:
- `static_site_domain`
- `app_url`
- `cloudfront_domain_name`
- `api_base_url`
- `cognito_user_pool_id` / `cognito_user_pool_client_id` / `cognito_domain`
- `drawings_bucket` / `assets_bucket`
- `dynamodb_table_name`
