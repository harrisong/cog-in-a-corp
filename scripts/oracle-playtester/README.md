# Oracle Cloud playtester

This service plays the latest `main` in a disposable Playwright container on an Ubuntu VM. It runs the repository’s office and WFH browser scenarios, including movement, interactions, clock-out and resume. It starts a new cycle five minutes after the last one finishes. It does not modify the game or merge PRs.

Use an **Always Free eligible** Ampere A1 VM in your OCI home region. An Ubuntu 24.04 ARM64 VM with 2 OCPUs and 8 GB RAM is a suggested starting size, subject to your tenancy’s remaining free compute and boot-volume allowance and regional capacity. Verify eligibility before provisioning. No inbound port is required for the worker; use your existing SSH or OCI Bastion access for setup. It needs outbound access to GitHub, npm and Microsoft’s container registry.

On the VM, install Git, Docker Engine and GitHub CLI (`gh`). From this repository’s checkout:

```sh
sudo install -d -m 0755 /opt/cog-playtester
sudo install -m 0755 scripts/oracle-playtester/run.sh /opt/cog-playtester/run.sh
sudo install -d -m 0700 /etc/cog-playtester
sudo install -m 0600 /dev/null /etc/cog-playtester/github-token
sudoedit /etc/cog-playtester/github-token
sudo install -m 0644 scripts/oracle-playtester/cog-playtester.service /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now cog-playtester.service
sudo journalctl -u cog-playtester.service -f
```

Put a fine-grained GitHub token for **only `harrisong/cog-in-a-corp`**, with **Issues: read and write**, in the credential file. The host uses it to search for existing reports and create issues after two failures at the same step. The game container never gets the token. Network and setup failures are logged locally. A passing cycle logs `Playthrough passed`; monitor with `journalctl`. Stop with `sudo systemctl disable --now cog-playtester`.

The Playwright image matches the game’s locked browser version and supports ARM64 and AMD64. When updating Playwright, update the pinned image version and manifest digest here too. The VM picks up game changes each cycle; reinstall the script and service when either changes.
