# Provider and Terraform versions. The module configures no provider: the caller does, with
# default_tags carrying at least the Project tag (see ../README.md).
terraform {
  required_version = ">= 1.16"

  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 6.0"
    }
  }
}
