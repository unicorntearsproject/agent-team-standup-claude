variable "name_prefix" {
  description = "Prefix of every resource name, e.g. \"acme-board\". Lowercase letters, digits and hyphens."
  type        = string

  validation {
    condition     = can(regex("^[a-z][a-z0-9-]{1,22}[a-z0-9]$", var.name_prefix))
    error_message = "name_prefix must be 3-24 lowercase letters, digits or hyphens, starting with a letter."
  }
}

variable "tags" {
  description = "Tags for every resource. Must include Project. Set the same map as the provider's default_tags."
  type        = map(string)

  validation {
    condition     = contains(keys(var.tags), "Project") && length(trimspace(lookup(var.tags, "Project", ""))) > 0
    error_message = "tags must include a non-empty Project tag."
  }
}

variable "allowed_cidrs" {
  description = "IPv4 CIDR blocks allowed to open the board, e.g. [\"203.0.113.0/24\"]. Everyone else gets 403."
  type        = list(string)

  validation {
    condition     = length(var.allowed_cidrs) > 0 && length(var.allowed_cidrs) <= 100
    error_message = "allowed_cidrs needs between 1 and 100 entries."
  }

  validation {
    condition = alltrue([
      for c in var.allowed_cidrs : can(regex("^(\\d{1,3}\\.){3}\\d{1,3}/\\d{1,2}$", c)) && can(cidrhost(c, 0))
    ])
    error_message = "Every allowed_cidrs entry must be an IPv4 CIDR block such as 203.0.113.0/24."
  }
}

variable "prefix" {
  description = "Folder in the bucket (and path on the site) that holds the board, without slashes."
  type        = string
  default     = "in-flight"

  validation {
    condition     = can(regex("^[a-z0-9][a-z0-9-]{0,62}$", var.prefix))
    error_message = "prefix must be lowercase letters, digits and hyphens, without slashes."
  }
}

variable "bucket_name" {
  description = "Bucket name. Default: \"<name_prefix>-<account id>\"."
  type        = string
  default     = null
}

variable "force_destroy" {
  description = "Let terraform destroy delete the bucket while it still holds the page."
  type        = bool
  default     = false
}

variable "use_waf" {
  description = "Also put an AWS WAF IP allowlist in front (about $6/month). Needs the aws provider in us-east-1."
  type        = bool
  default     = false
}

variable "aliases" {
  description = "Custom host names for the board. Empty: use the cloudfront.net name."
  type        = list(string)
  default     = []
}

variable "acm_certificate_arn" {
  description = "ACM certificate (in us-east-1) covering every alias. Required when aliases is set."
  type        = string
  default     = null

  validation {
    condition     = length(var.aliases) == 0 || var.acm_certificate_arn != null
    error_message = "acm_certificate_arn is required when aliases is set."
  }
}

variable "price_class" {
  description = "CloudFront price class. PriceClass_100 is the cheapest."
  type        = string
  default     = "PriceClass_100"

  validation {
    condition     = contains(["PriceClass_100", "PriceClass_200", "PriceClass_All"], var.price_class)
    error_message = "price_class must be PriceClass_100, PriceClass_200 or PriceClass_All."
  }
}

variable "github_repository" {
  description = "\"owner/repo\" allowed to publish through GitHub Actions OIDC. Null: no publisher role."
  type        = string
  default     = null

  validation {
    condition     = var.github_repository == null || can(regex("^[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+$", var.github_repository))
    error_message = "github_repository must look like owner/repo."
  }
}

variable "github_ref" {
  description = "Git ref the publisher role trusts, e.g. refs/heads/main."
  type        = string
  default     = "refs/heads/main"
}

variable "create_github_oidc_provider" {
  description = "Create the account's GitHub OIDC provider. Leave false when the account already has one (it is account-wide)."
  type        = bool
  default     = false
}
