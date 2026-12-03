output "bucket" {
  description = "The bucket that holds the page."
  value       = aws_s3_bucket.board.bucket
}

output "prefix" {
  description = "The folder in the bucket that holds index.html."
  value       = var.prefix
}

output "distribution_id" {
  description = "CloudFront distribution id, for invalidations."
  value       = aws_cloudfront_distribution.board.id
}

output "url" {
  description = "Where the board is served."
  value       = "https://${local.hostname}/${var.prefix}/"
}

output "publisher_role_arn" {
  description = "Role GitHub Actions assumes to publish, or null."
  value       = local.publisher ? aws_iam_role.publisher[0].arn : null
}
