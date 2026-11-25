#!/usr/bin/env bash
# Provision the AWS infrastructure for hosting Possessed on a single EC2 VM.
#
# Creates: an IAM role + instance profile that can call Bedrock, a security group
# (80 open to the world, 22 open to your IP), and a t3.small running Amazon Linux 2023
# with Docker pre-installed. It does NOT copy the code or start the app — the script
# prints the exact rsync + ssh commands to finish once the box is up.
#
# You run this yourself: it needs an AWS profile with EC2 + IAM permissions and creates
# billable resources. Nothing here is run automatically.
#
# Usage:
#   AWS_PROFILE=you AWS_REGION=us-east-1 KEY_NAME=my-keypair ./scripts/deploy-ec2.sh
set -euo pipefail

REGION="${AWS_REGION:-us-east-1}"
ROLE="possessed-ec2"
PROFILE_NAME="possessed-ec2"
SG="possessed-sg"
KEY_NAME="${KEY_NAME:?Set KEY_NAME to an existing EC2 key pair in $REGION (for SSH)}"
INSTANCE_TYPE="${INSTANCE_TYPE:-t3.small}"
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

echo "Region: $REGION   Instance: $INSTANCE_TYPE   Key: $KEY_NAME"

# 1) IAM role + instance profile that may invoke Bedrock.
if ! aws iam get-role --role-name "$ROLE" >/dev/null 2>&1; then
  aws iam create-role --role-name "$ROLE" \
    --assume-role-policy-document '{"Version":"2012-10-17","Statement":[{"Effect":"Allow","Principal":{"Service":"ec2.amazonaws.com"},"Action":"sts:AssumeRole"}]}' >/dev/null
  aws iam put-role-policy --role-name "$ROLE" --policy-name bedrock-invoke \
    --policy-document "file://$HERE/deploy/bedrock-policy.json"
  aws iam create-instance-profile --instance-profile-name "$PROFILE_NAME" >/dev/null
  aws iam add-role-to-instance-profile --instance-profile-name "$PROFILE_NAME" --role-name "$ROLE"
  echo "Created IAM role + instance profile $PROFILE_NAME"
  sleep 10 # let the instance profile propagate before launch
else
  echo "IAM role $ROLE already exists — reusing"
fi

# 2) Security group: 80 from anywhere, 22 from your current public IP.
VPC_ID="$(aws ec2 describe-vpcs --region "$REGION" --filters Name=isDefault,Values=true \
  --query 'Vpcs[0].VpcId' --output text)"
if ! aws ec2 describe-security-groups --region "$REGION" --group-names "$SG" >/dev/null 2>&1; then
  SG_ID="$(aws ec2 create-security-group --region "$REGION" --group-name "$SG" \
    --description "Possessed demo" --vpc-id "$VPC_ID" --query GroupId --output text)"
  MYIP="$(curl -s https://checkip.amazonaws.com)"
  aws ec2 authorize-security-group-ingress --region "$REGION" --group-id "$SG_ID" \
    --ip-permissions "IpProtocol=tcp,FromPort=80,ToPort=80,IpRanges=[{CidrIp=0.0.0.0/0}]" \
    "IpProtocol=tcp,FromPort=22,ToPort=22,IpRanges=[{CidrIp=${MYIP}/32}]" >/dev/null
  echo "Created security group $SG ($SG_ID); SSH limited to ${MYIP}/32"
else
  SG_ID="$(aws ec2 describe-security-groups --region "$REGION" --group-names "$SG" \
    --query 'SecurityGroups[0].GroupId' --output text)"
  echo "Security group $SG already exists ($SG_ID) — reusing"
fi

# 3) Latest Amazon Linux 2023 AMI, with Docker + compose installed via user-data.
AMI="$(aws ssm get-parameters --region "$REGION" \
  --names /aws/service/ami-amazon-linux-latest/al2023-ami-kernel-default-x86_64 \
  --query 'Parameters[0].Value' --output text)"

USERDATA="$(cat <<'EOF'
#!/bin/bash
dnf update -y
dnf install -y docker rsync
systemctl enable --now docker
usermod -aG docker ec2-user
DOCKER_CONFIG=/usr/local/lib/docker
mkdir -p $DOCKER_CONFIG/cli-plugins
curl -sSL https://github.com/docker/compose/releases/latest/download/docker-compose-linux-x86_64 \
  -o $DOCKER_CONFIG/cli-plugins/docker-compose
chmod +x $DOCKER_CONFIG/cli-plugins/docker-compose
mkdir -p /home/ec2-user/possessed && chown ec2-user:ec2-user /home/ec2-user/possessed
EOF
)"

IID="$(aws ec2 run-instances --region "$REGION" --image-id "$AMI" \
  --instance-type "$INSTANCE_TYPE" --key-name "$KEY_NAME" \
  --security-group-ids "$SG_ID" \
  --iam-instance-profile "Name=$PROFILE_NAME" \
  --block-device-mappings 'DeviceName=/dev/xvda,Ebs={VolumeSize=16,VolumeType=gp3}' \
  --user-data "$USERDATA" \
  --tag-specifications 'ResourceType=instance,Tags=[{Key=Name,Value=possessed}]' \
  --query 'Instances[0].InstanceId' --output text)"
echo "Launched $IID — waiting for it to come up..."
aws ec2 wait instance-running --region "$REGION" --instance-ids "$IID"

# Containers reach the instance role through IMDS, which is one network hop away by
# default — the Docker bridge adds a hop, so raise the limit to 2 or the AWS SDK inside
# the container can't get Bedrock credentials.
aws ec2 modify-instance-metadata-options --region "$REGION" --instance-id "$IID" \
  --http-put-response-hop-limit 2 --http-endpoint enabled >/dev/null
IP="$(aws ec2 describe-instances --region "$REGION" --instance-ids "$IID" \
  --query 'Reservations[0].Instances[0].PublicIpAddress' --output text)"

cat <<FINISH

Instance ready at $IP (give it ~2 min to finish installing Docker).

Finish the deploy from your machine:

  rsync -az --exclude node_modules --exclude .data --exclude .git \
    "$HERE"/ ec2-user@$IP:/home/ec2-user/possessed/
  ssh ec2-user@$IP 'cd possessed && docker compose up -d --build'

Then open:  http://$IP/
FINISH
