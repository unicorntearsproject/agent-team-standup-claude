# In-flight board hosting on AWS

- **Owner:** Unicorn Tears Project
- **Status:** Maintained
- **Last updated:** 2026-12-02

An optional Terraform module that serves a team's in-flight board page from a private S3 bucket through CloudFront, to an IP allowlist only. Teams that don't need AWS keep the board in the wiki instead (see [docs/board.md](../../docs/board.md)). Why it is built this way: [ADR 0005](../../docs/adr/0005-in-flight-board-hosting.md).

## What it creates

- A private S3 bucket: public access blocked, bucket owner enforced (ACLs off), SSE-S3 (AES256), TLS-only bucket policy, and a lifecycle rule that aborts incomplete multipart uploads after 7 days.
- A CloudFront distribution with an origin access control. The bucket policy lets only this distribution read, and only `<prefix>/*`.
- A CloudFront Function on every viewer request. It enforces the IP allowlist (403 for everyone else), serves `<prefix>/index.html` for `/<prefix>` and `/<prefix>/`, and redirects `/` to the board. Caching is off (managed `CachingDisabled` policy).
- **Optional** (`use_waf = true`): an AWS WAF IP set and web ACL with the same allowlist. The function then skips its own check.
- **Optional** (`aliases` + `acm_certificate_arn`): a custom domain. By default the board is served on the distribution's `cloudfront.net` name.
- **Optional** (`github_repository = "owner/repo"`): a publisher role for GitHub Actions OIDC. It can only `s3:PutObject` under the prefix and `cloudfront:CreateInvalidation` on this distribution.

Logging is off. IPv6 is disabled on the distribution because the allowlist is IPv4: without an AAAA record, dual-stack clients connect over IPv4.

## Versions

- Terraform `>= 1.16`; checked with Terraform 1.16.5.
- `hashicorp/aws` `~> 6.0`. The latest release on 2026-12-02 was **6.74.0** (published 2026-11-23), from `https://registry.terraform.io/v1/providers/hashicorp/aws`.

## Inputs

| Name | Default | What it is |
| --- | --- | --- |
| `name_prefix` | required | Prefix of every resource name, 3 to 24 lowercase letters, digits or hyphens. |
| `tags` | required | Tags for every resource. Must include a non-empty `Project`. |
| `allowed_cidrs` | required | 1 to 100 IPv4 CIDR blocks allowed to open the board. |
| `prefix` | `in-flight` | Folder in the bucket and path on the site. |
| `bucket_name` | `<name_prefix>-<account id>` | Bucket name override. |
| `force_destroy` | `false` | Let `destroy` remove the bucket while it holds the page. |
| `use_waf` | `false` | Add the WAF allowlist. The aws provider must be in `us-east-1`. |
| `aliases` | `[]` | Custom host names. |
| `acm_certificate_arn` | `null` | Certificate in `us-east-1`; required with `aliases`. |
| `price_class` | `PriceClass_100` | CloudFront price class. |
| `github_repository` | `null` | `owner/repo` allowed to publish through GitHub OIDC. |
| `github_ref` | `refs/heads/main` | Ref the publisher role trusts. |
| `create_github_oidc_provider` | `false` | Create the account-wide GitHub OIDC provider. Leave `false` if the account already has one. |

## Outputs

`bucket`, `prefix`, `distribution_id`, `url` and `publisher_role_arn` (null without a role). Pass `bucket`, `prefix` and `distribution_id` to `ats board publish`.

## Tags

The module adds `var.tags` to every resource that takes tags. Also set the same map as the provider's `default_tags`, so anything else in the stack carries it (both examples do).

## Using it

- Plain Terraform: [examples/terraform/main.tf](examples/terraform/main.tf).
- Terragrunt: [examples/terragrunt/terragrunt.hcl](examples/terragrunt/terragrunt.hcl).

Always `init -reconfigure`, `validate`, `plan -out=tfplan`, review the plan, then `apply tfplan`.

## Cost

Monthly, in US dollars, for one small board viewed by a team. All figures are *(estimate)*. CloudFront and WAF prices are from the AWS pricing pages read on 2026-12-02; S3 prices are *(verify)*.

| Resource | When | Monthly cost | Why |
| --- | --- | --- | --- |
| S3 bucket (one page of about 50 KB) | always | under $0.01 | Storage of one small object, plus a few PUTs a day and the GETs CloudFront makes. |
| CloudFront distribution | always | $0.00 | The always-free tier covers 1 TB out, 10,000,000 requests and 2,000,000 function invocations a month. |
| CloudFront Function | always | $0.00 | Inside the free 2,000,000 invocations; after that $0.10 per million. |
| CloudFront invalidations | when used | $0.00 | The first 1,000 paths a month are free; `ats board publish` sends one. |
| Origin access control, IAM role, OIDC provider | always / optional | $0.00 | No charge. |
| WAF web ACL + one rule + IP set | `use_waf = true` | about $6.00 | $5 per web ACL and $1 per rule a month, plus $0.60 per million requests, through 2027-01-31. AWS announced that web ACL and rule charges are removed from 2027-02-01, leaving the request charge. |
| **Total, default** | | **about $0.00 to $0.05** | |
| **Total, with WAF** | | **about $6.00** (until 2027-01-31) | |

## IAM actions the deploying user needs

For the default configuration (no WAF, no publisher role). `ats init` checks this list, which is also exported as [iam-actions.json](iam-actions.json). The list covers plan, apply, destroy and one first publish. Some entries are *(verify)*: the AWS provider's read calls change between releases, so check the list against a real plan before you tighten a policy to it.

| Service | Actions |
| --- | --- |
| STS | `sts:GetCallerIdentity` |
| S3 bucket | `s3:CreateBucket`, `s3:DeleteBucket`, `s3:ListBucket`, `s3:GetBucketLocation`, `s3:GetBucketTagging`, `s3:PutBucketTagging` |
| S3 settings | `s3:GetBucketPolicy`, `s3:PutBucketPolicy`, `s3:DeleteBucketPolicy`, `s3:GetBucketPublicAccessBlock`, `s3:PutBucketPublicAccessBlock`, `s3:GetBucketOwnershipControls`, `s3:PutBucketOwnershipControls`, `s3:GetEncryptionConfiguration`, `s3:PutEncryptionConfiguration`, `s3:GetLifecycleConfiguration`, `s3:PutLifecycleConfiguration` |
| S3 reads made by the provider on refresh | `s3:GetBucketAcl`, `s3:GetBucketCORS`, `s3:GetBucketWebsite`, `s3:GetBucketVersioning`, `s3:GetAccelerateConfiguration`, `s3:GetBucketRequestPayment`, `s3:GetBucketLogging`, `s3:GetReplicationConfiguration`, `s3:GetBucketObjectLockConfiguration` |
| S3 publish | `s3:PutObject` |
| CloudFront distribution | `cloudfront:CreateDistribution`, `cloudfront:GetDistribution`, `cloudfront:GetDistributionConfig`, `cloudfront:UpdateDistribution`, `cloudfront:DeleteDistribution`, `cloudfront:TagResource`, `cloudfront:UntagResource`, `cloudfront:ListTagsForResource` |
| CloudFront origin access control | `cloudfront:CreateOriginAccessControl`, `cloudfront:GetOriginAccessControl`, `cloudfront:UpdateOriginAccessControl`, `cloudfront:DeleteOriginAccessControl` |
| CloudFront Function | `cloudfront:CreateFunction`, `cloudfront:DescribeFunction`, `cloudfront:GetFunction`, `cloudfront:UpdateFunction`, `cloudfront:PublishFunction`, `cloudfront:DeleteFunction` |
| CloudFront cache policy lookup and publish | `cloudfront:ListCachePolicies`, `cloudfront:GetCachePolicy`, `cloudfront:CreateInvalidation` |

Extra actions for the optional parts, not in `iam-actions.json`:

| Option | Actions |
| --- | --- |
| `use_waf = true` | `wafv2:CreateIPSet`, `wafv2:GetIPSet`, `wafv2:UpdateIPSet`, `wafv2:DeleteIPSet`, `wafv2:CreateWebACL`, `wafv2:GetWebACL`, `wafv2:UpdateWebACL`, `wafv2:DeleteWebACL`, `wafv2:TagResource`, `wafv2:UntagResource`, `wafv2:ListTagsForResource` *(verify)* |
| `github_repository` set | `iam:CreateRole`, `iam:GetRole`, `iam:DeleteRole`, `iam:TagRole`, `iam:UntagRole`, `iam:UpdateAssumeRolePolicy`, `iam:PutRolePolicy`, `iam:GetRolePolicy`, `iam:DeleteRolePolicy`, `iam:ListRolePolicies`, `iam:ListAttachedRolePolicies`, `iam:ListInstanceProfilesForRole`, `iam:GetOpenIDConnectProvider`, `iam:ListOpenIDConnectProviders` |
| `create_github_oidc_provider = true` | `iam:CreateOpenIDConnectProvider`, `iam:DeleteOpenIDConnectProvider`, `iam:TagOpenIDConnectProvider` |

## Limits

- CloudFront Functions code is limited in size (10 KB *(verify)*). The allowlist is rendered into the function, so `allowed_cidrs` is capped at 100 entries.
- A CloudFront web ACL must be created in `us-east-1`.
