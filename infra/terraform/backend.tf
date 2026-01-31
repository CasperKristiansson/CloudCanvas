terraform {
  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 6.15.0"
    }
    archive = {
      source  = "hashicorp/archive"
      version = "~> 2.4.0"
    }
    random = {
      source  = "hashicorp/random"
      version = "~> 3.6"
    }
  }

  backend "s3" {
    bucket         = "cloudcanvas-terraform-state-bucket-dev"
    key            = "terraform/state.tfstate"
    region         = "eu-north-1"
    dynamodb_table = "cloudcanvas-terraform-state-lock-dev"
    encrypt        = true
    profile        = "Personal"
  }

  required_version = ">= 1.3.0"
}
