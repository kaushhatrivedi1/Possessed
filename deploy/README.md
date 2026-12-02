# Deploying Possessed on AWS

Possessed is hosted as a single **EC2 VM running Docker**, with **Caddy** in front. A VM is used
(not App Runner or Fargate) because a séance holds a Server-Sent-Events stream open for 1–3 minutes,
which App Runner's ~120 s request cap would cut off, and because the VM's disk keeps the SQLite data
(accounts, run history) across restarts. EC2 specifically — not Lightsail — because the app reads
Bedrock credentials from an **IAM instance role**, which Lightsail VMs can't attach.

The container runs the whole stack (`node scripts/demo.mjs live`): three Wanderly instances
(3101/3102/3103), the web app (3300) and Pixel, the sample agent (3110). Caddy on port 80 exposes
the web app, and Pixel under `/sample-agent/` (`/sample-agent/chat` and `/sample-agent/chat-fixed`).

> **Voices:** on Linux the app uses Amazon Polly (`deploy/bedrock-policy.json` grants
> `polly:SynthesizeSpeech`); lines are cached in SQLite so each is synthesized once.

## Fast path — provisioning script

Needs the AWS CLI configured with EC2 + IAM permissions and an existing EC2 key pair in the region.

```bash
AWS_PROFILE=you AWS_REGION=us-east-1 KEY_NAME=your-keypair ./scripts/deploy-ec2.sh
```

It creates the IAM role + instance profile (Bedrock access), a security group (80 open, 22 limited
to your IP), and a `t3.small` on Amazon Linux 2023 with Docker installed. When it finishes it prints
the `rsync` + `ssh` commands to copy the code up and start the stack. Then open `http://<public-ip>/`.

## Manual path

1. **IAM role** `possessed-ec2` — trust policy for `ec2.amazonaws.com`, with
   `deploy/bedrock-policy.json` attached; create an instance profile of the same name and add the
   role to it.
2. **Security group** `possessed-sg` in your default VPC — inbound TCP **80** from `0.0.0.0/0`,
   inbound TCP **22** from your IP. (Add **443** later if you attach a domain.)
3. **Launch** a `t3.small`, Amazon Linux 2023, 16 GB gp3 root, the `possessed-ec2` instance profile,
   `possessed-sg`, and your key pair. Then raise the IMDS hop limit to 2 so the **container** can
   reach the instance role (the Docker bridge adds a network hop; the default limit of 1 blocks it,
   and Bedrock calls fail with no credentials):
   ```bash
   aws ec2 modify-instance-metadata-options --instance-id <id> \
     --http-put-response-hop-limit 2 --http-endpoint enabled
   ```
4. **Install Docker** on the box:
   ```bash
   sudo dnf install -y docker rsync && sudo systemctl enable --now docker
   sudo usermod -aG docker ec2-user   # re-login after this
   # docker compose plugin:
   sudo mkdir -p /usr/local/lib/docker/cli-plugins
   sudo curl -sSL https://github.com/docker/compose/releases/latest/download/docker-compose-linux-x86_64 \
     -o /usr/local/lib/docker/cli-plugins/docker-compose
   sudo chmod +x /usr/local/lib/docker/cli-plugins/docker-compose
   ```
5. **Copy the code up and start it** (from your machine):
   ```bash
   rsync -az --exclude node_modules --exclude .data --exclude .git ./ ec2-user@<ip>:~/possessed/
   ssh ec2-user@<ip> 'cd possessed && docker compose up -d --build'
   ```
6. Open **`http://<public-ip>/`**, pick **Harbor, as shipped**, and run a séance.

Once the repo is on GitHub, step 5 becomes `git clone` on the box instead of `rsync`.

## Redeploy after code changes

```bash
rsync -az --exclude node_modules --exclude .data --exclude .git ./ ec2-user@<ip>:~/possessed/
ssh ec2-user@<ip> 'cd possessed && docker compose up -d --build'
```

Data in `~/possessed/data` (bind-mounted to the app's `.data`) survives rebuilds.

## Turning on HTTPS

Point a domain's A record at the instance's public IP, replace the `:80 { … }` block in
`../Caddyfile` with the `your.domain.com { … }` block shown there, allow 443 in the security group,
and `docker compose up -d`. Caddy fetches and renews the certificate automatically.

## Cost / abuse note

Every séance makes real Bedrock calls, so a public URL spends money per run. Keep the URL unlisted,
or enable the commented `basic_auth` block in `../Caddyfile` (a shared passphrase for judges).
Stop paying for compute with `docker compose down` or by stopping the instance when not demoing.
