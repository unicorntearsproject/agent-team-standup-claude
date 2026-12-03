# Terragrunt use of the in-flight board module for the fictional Acme team.
# Run: terragrunt init -reconfigure, validate, plan -out=tfplan, review, apply tfplan.

locals {
  profile = "acme"
  region  = "us-east-1"
  tags = {
    Project   = "acme-board"
    ManagedBy = "terragrunt"
  }
}

terraform {
  # Pin to a released tag of the framework in real use.
  source = "../../terraform"
}

remote_state {
  backend = "s3"
  generate = {
    path      = "backend.tf"
    if_exists = "overwrite_terragrunt"
  }
  config = {
    bucket       = "acme-terraform-state-111122223333"
    key          = "inflight-board/terraform.tfstate"
    region       = local.region
    profile      = local.profile
    encrypt      = true
    use_lockfile = true
  }
}

generate "provider" {
  path      = "provider.tf"
  if_exists = "overwrite_terragrunt"
  contents  = <<-HCL
    provider "aws" {
      profile = "${local.profile}"
      region  = "${local.region}"
      default_tags {
        tags = ${jsonencode(local.tags)}
      }
    }
  HCL
}

inputs = {
  name_prefix   = "acme-board"
  tags          = local.tags
  allowed_cidrs = ["203.0.113.0/24", "198.51.100.7/32"]
}
