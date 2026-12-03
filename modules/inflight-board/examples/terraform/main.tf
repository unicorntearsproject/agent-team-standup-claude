# Plain Terraform use of the in-flight board module for the fictional Acme team.
# Configure your own backend; the values below are placeholders.

terraform {
  required_version = ">= 1.16"
  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 6.0"
    }
  }
}

locals {
  tags = {
    Project   = "acme-board"
    ManagedBy = "terraform"
  }
}

provider "aws" {
  profile = "acme"
  region  = "us-east-1"
  default_tags {
    tags = local.tags
  }
}

module "inflight_board" {
  source = "../../terraform"

  name_prefix   = "acme-board"
  tags          = local.tags
  allowed_cidrs = ["203.0.113.0/24", "198.51.100.7/32"]

  # Optional:
  # github_repository = "acme/acme-hub"
  # aliases             = ["board.acme.example"]
  # acm_certificate_arn = "arn:aws:acm:us-east-1:111122223333:certificate/..."
}

output "board_url" {
  value = module.inflight_board.url
}

output "board_bucket" {
  value = module.inflight_board.bucket
}

output "board_distribution_id" {
  value = module.inflight_board.distribution_id
}
