#!/bin/sh
set -e

echo "🔐 Decrypting environment file using AWS KMS..."

aws kms decrypt \
  --ciphertext-blob fileb:///app/.env.enc \
  --output text \
  --query Plaintext \
  --region ${AWS_REGION:-us-east-1} \
  | base64 -d > /app/.env

echo "✅ Decryption complete. Starting application..."
exec node server.js
