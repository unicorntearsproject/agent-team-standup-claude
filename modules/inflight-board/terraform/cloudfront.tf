# The CloudFront distribution in front of the bucket. A CloudFront Function on every viewer
# request (1) enforces the IP allowlist unless WAF does, (2) serves <prefix>/index.html for the
# folder URL and (3) sends "/" to the board. Caching is off: the page is small and must be current.

locals {
  origin_id     = "board-bucket"
  custom_domain = length(var.aliases) > 0
  hostname      = local.custom_domain ? var.aliases[0] : aws_cloudfront_distribution.board.domain_name
}

data "aws_cloudfront_cache_policy" "disabled" {
  name = "Managed-CachingDisabled"
}

resource "aws_cloudfront_origin_access_control" "board" {
  name                              = "${var.name_prefix}-board"
  description                       = "CloudFront reads the in-flight board bucket"
  origin_access_control_origin_type = "s3"
  signing_behavior                  = "always"
  signing_protocol                  = "sigv4"
}

resource "aws_cloudfront_function" "board" {
  name    = "${var.name_prefix}-board-viewer"
  runtime = "cloudfront-js-2.0"
  comment = "IP allowlist and index.html for the in-flight board"
  publish = true
  code = templatefile("${path.module}/viewer-request.js.tftpl", {
    allowed_cidrs = jsonencode(var.allowed_cidrs)
    enforce       = var.use_waf ? "false" : "true"
    prefix        = var.prefix
  })
}

resource "aws_cloudfront_distribution" "board" {
  enabled         = true
  comment         = "${var.name_prefix} in-flight board"
  aliases         = var.aliases
  price_class     = var.price_class
  is_ipv6_enabled = false # the allowlist is IPv4: no AAAA record, so clients connect over IPv4
  http_version    = "http2and3"
  web_acl_id      = var.use_waf ? aws_wafv2_web_acl.board[0].arn : null
  tags            = var.tags

  origin {
    domain_name              = aws_s3_bucket.board.bucket_regional_domain_name
    origin_id                = local.origin_id
    origin_access_control_id = aws_cloudfront_origin_access_control.board.id
  }

  default_cache_behavior {
    target_origin_id       = local.origin_id
    viewer_protocol_policy = "redirect-to-https"
    allowed_methods        = ["GET", "HEAD"]
    cached_methods         = ["GET", "HEAD"]
    compress               = true
    cache_policy_id        = data.aws_cloudfront_cache_policy.disabled.id

    function_association {
      event_type   = "viewer-request"
      function_arn = aws_cloudfront_function.board.arn
    }
  }

  restrictions {
    geo_restriction {
      restriction_type = "none"
    }
  }

  viewer_certificate {
    cloudfront_default_certificate = local.custom_domain ? null : true
    acm_certificate_arn            = local.custom_domain ? var.acm_certificate_arn : null
    ssl_support_method             = local.custom_domain ? "sni-only" : null
    minimum_protocol_version       = local.custom_domain ? "TLSv1.2_2021" : null
  }
}
