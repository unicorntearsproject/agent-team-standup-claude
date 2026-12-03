# Optional AWS WAF allowlist (use_waf = true): the same CIDRs as an IP set, default action block.
# A CloudFront web ACL must be created in us-east-1, so the caller's aws provider must be there.

resource "aws_wafv2_ip_set" "board" {
  count              = var.use_waf ? 1 : 0
  name               = "${var.name_prefix}-board-allow"
  description        = "Addresses allowed to open the in-flight board"
  scope              = "CLOUDFRONT"
  ip_address_version = "IPV4"
  addresses          = var.allowed_cidrs
  tags               = var.tags
}

resource "aws_wafv2_web_acl" "board" {
  count       = var.use_waf ? 1 : 0
  name        = "${var.name_prefix}-board"
  description = "Only the allowlist may open the in-flight board"
  scope       = "CLOUDFRONT"
  tags        = var.tags

  default_action {
    block {}
  }

  rule {
    name     = "allowlist"
    priority = 0
    action {
      allow {}
    }
    statement {
      ip_set_reference_statement {
        arn = aws_wafv2_ip_set.board[0].arn
      }
    }
    visibility_config {
      cloudwatch_metrics_enabled = false
      metric_name                = "${var.name_prefix}-board-allowlist"
      sampled_requests_enabled   = false
    }
  }

  visibility_config {
    cloudwatch_metrics_enabled = false
    metric_name                = "${var.name_prefix}-board"
    sampled_requests_enabled   = false
  }
}
