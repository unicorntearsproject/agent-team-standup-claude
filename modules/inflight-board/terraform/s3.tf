# The private bucket that holds the page. Only the distribution can read it, and only under
# <prefix>/; nothing is public, objects are encrypted with S3-managed keys, ACLs are off.

data "aws_caller_identity" "current" {}

locals {
  bucket_name = coalesce(var.bucket_name, "${var.name_prefix}-${data.aws_caller_identity.current.account_id}")
}

resource "aws_s3_bucket" "board" {
  bucket        = local.bucket_name
  force_destroy = var.force_destroy
  tags          = var.tags
}

resource "aws_s3_bucket_public_access_block" "board" {
  bucket                  = aws_s3_bucket.board.id
  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}

resource "aws_s3_bucket_ownership_controls" "board" {
  bucket = aws_s3_bucket.board.id
  rule {
    object_ownership = "BucketOwnerEnforced"
  }
}

resource "aws_s3_bucket_server_side_encryption_configuration" "board" {
  bucket = aws_s3_bucket.board.id
  rule {
    apply_server_side_encryption_by_default {
      sse_algorithm = "AES256"
    }
  }
}

resource "aws_s3_bucket_lifecycle_configuration" "board" {
  bucket = aws_s3_bucket.board.id
  rule {
    id     = "abort-incomplete-multipart-uploads"
    status = "Enabled"
    filter {}
    abort_incomplete_multipart_upload {
      days_after_initiation = 7
    }
  }
}

data "aws_iam_policy_document" "board_bucket" {
  statement {
    sid       = "CloudFrontReadsTheBoard"
    actions   = ["s3:GetObject"]
    resources = ["${aws_s3_bucket.board.arn}/${var.prefix}/*"]
    principals {
      type        = "Service"
      identifiers = ["cloudfront.amazonaws.com"]
    }
    condition {
      test     = "StringEquals"
      variable = "AWS:SourceArn"
      values   = [aws_cloudfront_distribution.board.arn]
    }
  }

  statement {
    sid       = "DenyInsecureTransport"
    effect    = "Deny"
    actions   = ["s3:*"]
    resources = [aws_s3_bucket.board.arn, "${aws_s3_bucket.board.arn}/*"]
    principals {
      type        = "*"
      identifiers = ["*"]
    }
    condition {
      test     = "Bool"
      variable = "aws:SecureTransport"
      values   = ["false"]
    }
  }
}

resource "aws_s3_bucket_policy" "board" {
  bucket     = aws_s3_bucket.board.id
  policy     = data.aws_iam_policy_document.board_bucket.json
  depends_on = [aws_s3_bucket_public_access_block.board]
}
