# Optional publisher role for GitHub Actions (github_repository set): assumed through the
# account's GitHub OIDC provider by one repository and ref. It can write the page and
# invalidate the distribution, nothing else.

locals {
  publisher       = var.github_repository != null
  github_oidc_url = "https://token.actions.githubusercontent.com"
  github_oidc_arn = local.publisher ? (var.create_github_oidc_provider ? aws_iam_openid_connect_provider.github[0].arn : data.aws_iam_openid_connect_provider.github[0].arn) : null
}

data "aws_iam_openid_connect_provider" "github" {
  count = local.publisher && !var.create_github_oidc_provider ? 1 : 0
  url   = local.github_oidc_url
}

resource "aws_iam_openid_connect_provider" "github" {
  count          = local.publisher && var.create_github_oidc_provider ? 1 : 0
  url            = local.github_oidc_url
  client_id_list = ["sts.amazonaws.com"]
  tags           = var.tags
}

data "aws_iam_policy_document" "publisher_trust" {
  count = local.publisher ? 1 : 0
  statement {
    actions = ["sts:AssumeRoleWithWebIdentity"]
    principals {
      type        = "Federated"
      identifiers = [local.github_oidc_arn]
    }
    condition {
      test     = "StringEquals"
      variable = "token.actions.githubusercontent.com:aud"
      values   = ["sts.amazonaws.com"]
    }
    condition {
      test     = "StringEquals"
      variable = "token.actions.githubusercontent.com:sub"
      values   = ["repo:${var.github_repository}:ref:${var.github_ref}"]
    }
  }
}

resource "aws_iam_role" "publisher" {
  count                = local.publisher ? 1 : 0
  name                 = "${var.name_prefix}-board-publisher"
  description          = "GitHub Actions publishes the in-flight board"
  assume_role_policy   = data.aws_iam_policy_document.publisher_trust[0].json
  max_session_duration = 3600
  tags                 = var.tags
}

data "aws_iam_policy_document" "publisher" {
  count = local.publisher ? 1 : 0
  statement {
    sid       = "WriteThePage"
    actions   = ["s3:PutObject"]
    resources = ["${aws_s3_bucket.board.arn}/${var.prefix}/*"]
  }
  statement {
    sid       = "InvalidateTheBoard"
    actions   = ["cloudfront:CreateInvalidation"]
    resources = [aws_cloudfront_distribution.board.arn]
  }
}

resource "aws_iam_role_policy" "publisher" {
  count  = local.publisher ? 1 : 0
  name   = "publish-the-board"
  role   = aws_iam_role.publisher[0].id
  policy = data.aws_iam_policy_document.publisher[0].json
}
