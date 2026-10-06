# Deploying to a server

Step-by-step, from an empty rented server to the site running on your domain with your current data. Every command is meant to be copied as-is; replace `example.ru` with your domain and `<server-ip>` with the server's address.

The whole procedure was rehearsed locally (import → tests → deploy → HTTPS login, websockets and images in a browser), so if a step fails, it is worth stopping and reading the error rather than improvising.

## What the finished setup looks like

```
Internet ──► Caddy (ports 80 + 443, HTTPS certificate obtained and renewed automatically)
               ├─ https://example.ru/backend/…  → backend  (FastAPI; also /backend/ws/… websockets)
               └─ https://example.ru/…          → frontend (Next.js)
             db (PostgreSQL) — reachable only by the backend, never from outside
```

Everything lives on **one address**. That is deliberate: the login cookie then belongs to that one site only, uploads can require login (browsers send the cookie with images only on the same site), and no cross-site requests exist at all.

---

## 1. Rent a server

- **Where:** a Russian provider (Selectel, Timeweb Cloud, Yandex Cloud, REG.RU VPS). Student names are personal data; storing them on a server in Russia avoids the 152-ФЗ question entirely.
- **Size:** at least 1 vCPU, 2 GB RAM (with swap — step 3), 20 GB disk; that runs the site and the nightly unit and integration tests. Browser tests on the server (`UPDATE_BROWSER_TESTS=1`) need about 40 GB disk and 4 GB RAM. 1 GB RAM is not enough: the frontend build alone needs 1–1.5 GB.
- **System:** Ubuntu 24.04 LTS.
- Add your SSH public key when creating it (`cat ~/.ssh/id_ed25519.pub` locally; create one with `ssh-keygen -t ed25519` if it doesn't exist).

## 2. Point the domain at it

At your domain registrar, in the DNS settings for `example.ru`:

| Type | Name | Value |
|---|---|---|
| A | `@` | `<server-ip>` |
| AAAA | `@` | the server's IPv6 address, **only if** it has one |

Wait until `ping example.ru` from your computer shows `<server-ip>` (minutes to a few hours). Caddy cannot obtain a certificate before that.

**Cyrillic domain (.рф):** everywhere this guide writes the domain in a config file, use its punycode form. Convert it at <https://www.punycoder.com> — e.g. `курс.рф` → `xn--j1aef.xn--p1ai`. Browsers will still show the Cyrillic name.

## 3. Lock the server down

Log in: `ssh root@<server-ip>`.

```bash
# a normal user with sudo, using the same SSH key
adduser --disabled-password --gecos "" course
usermod -aG sudo course
mkdir -p /home/course/.ssh && cp ~/.ssh/authorized_keys /home/course/.ssh/
chown -R course:course /home/course/.ssh && chmod 700 /home/course/.ssh
passwd course                      # a password for sudo only; SSH will not accept passwords

# SSH: keys only, no root login (a file named 00-… wins over the cloud image's own 50-cloud-init.conf)
printf 'PasswordAuthentication no\nKbdInteractiveAuthentication no\nPermitRootLogin no\n' > /etc/ssh/sshd_config.d/00-hardening.conf
sshd -t && systemctl restart ssh

# firewall: only SSH and the website
apt update && apt install -y ufw fail2ban unattended-upgrades rsync
ufw allow OpenSSH && ufw allow 80/tcp && ufw allow 443/tcp && ufw allow 443/udp
ufw --force enable

# automatic security updates, and banning IPs that hammer SSH
dpkg-reconfigure -f noninteractive unattended-upgrades
systemctl enable --now fail2ban
```

**Before closing this window**, open a second terminal and check `ssh course@<server-ip>` works. From now on use that.

With less than 4 GB RAM — add swap so the frontend build doesn't run out of memory (2 GB of swap; on a 20 GB disk don't make it bigger):

```bash
sudo fallocate -l 2G /swapfile && sudo chmod 600 /swapfile && sudo mkswap /swapfile && sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
```

> Docker publishes ports past `ufw`. That is safe here because the compose file only publishes Caddy's 80/443; the backend's port is bound to `127.0.0.1` and the database has no published port at all.

## 4. Install Docker

```bash
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker course
exit        # log in again so the group applies
```

`docker compose version` should print v2.24 or newer.

## 5. Put the code on the server

If the repository is on GitHub/GitLab (private is fine):

```bash
ssh-keygen -t ed25519 -f ~/.ssh/deploy -N ""
cat ~/.ssh/deploy.pub       # add as a read-only "Deploy key" in the repository settings
printf 'Host github.com\n  IdentityFile ~/.ssh/deploy\n' >> ~/.ssh/config
git clone git@github.com:<you>/<repo>.git ~/course
```

Without a remote repository, copy it from your computer instead (from the project folder):

```bash
rsync -a --exclude node_modules --exclude .next --exclude backend/uploads --exclude backend/backups \
      --exclude .env --exclude deploy/out ./ course@<server-ip>:~/course/
```

## 6. Create `.env` on the server

```bash
cd ~/course
cp .env.example .env
python3 -c "import secrets; print('AUTH_SECRET=' + secrets.token_urlsafe(48)); print('DB_PASSWORD=' + secrets.token_urlsafe(24))"
nano .env
```

Fill in:

```
DB_PASSWORD=<the generated one>
AUTH_SECRET=<the generated one>
TEACHER_PASSWORD=<anything strong — only used if the database were empty>
SITE_ADDRESS=example.ru
PUBLIC_URL=https://example.ru
```

- **Never reuse the secrets from your computer.** The old `AUTH_SECRET` is in the git history; the backend refuses to start over HTTPS with it or with anything shorter than 32 characters.
- A new `AUTH_SECRET` logs everyone out once — they simply sign in again.
- `chmod 600 .env` so only your user can read it.

## 7. Move your data

**On your computer**, in the project folder:

```bash
./deploy/export-data.sh
scp deploy/out/course.dump deploy/out/uploads.tar.gz course@<server-ip>:~/course/deploy/out/
```

(create the folder first if needed: `ssh course@<server-ip> mkdir -p ~/course/deploy/out`)

**On the server:**

```bash
cd ~/course
./deploy/import-data.sh
```

It loads the database, unpacks the uploaded files, and rewrites the image links saved inside content (slides, exam tasks, tooltips, whiteboards — 10 rows today) from `http://localhost/backend` to `https://example.ru/backend`. It refuses to run a second time on a database that already has data, so it cannot overwrite anything.

Your accounts come across with their passwords unchanged, including the teacher account. The old local backups in `backend/backups/` are **not** copied: they contain the old local links. Make a fresh backup on the server from «Изменения → Резервные копии» once it is running.

## 8. Start

```bash
./start.sh
```

This builds everything, runs all tests (about 5 minutes the first time), and only then starts the site. At the end it prints `Сайт: https://example.ru`. The first HTTPS request can take ~20 seconds while Caddy obtains the certificate.

Check, in a browser:

- [ ] `http://example.ru` redirects to `https://example.ru` and the padlock is shown.
- [ ] Log in as the teacher; the home page, theory slides (with images) and exams open.
- [ ] Log in as a student in another browser; the online dot turns green for the teacher.
- [ ] Open a lesson whiteboard, draw, and see it on the other side.
- [ ] Upload a solution photo; it shows up.
- [ ] Run Python in a whiteboard widget (checks the isolation headers).
- [ ] Import a variant from kompege.ru (checks the server can reach kompege).

## 9. Nightly off-server backups

The app already makes a daily backup at 04:00, but it sits on the same disk. Add a copy outside Docker and, ideally, outside the server:

```bash
sudo mkdir -p /var/backups/course && sudo chown course:course /var/backups/course
crontab -e
```

Add the line:

```
30 4 * * * cd /home/course/course && ./deploy/nightly-dump.sh >> /var/backups/course/nightly.log 2>&1
```

It keeps 14 days of database dumps plus a mirror of the uploaded files in `/var/backups/course`.

For a copy off the server (strongly recommended — a lost disk or account takes the local copy with it), install `rclone` (`sudo apt install rclone`), run `rclone config` to connect e.g. Yandex Disk as a remote named `yadisk`, and change the cron line to:

```
30 4 * * * cd /home/course/course && RCLONE_REMOTE=yadisk:course-backups ./deploy/nightly-dump.sh >> /var/backups/course/nightly.log 2>&1
```

**Restoring a dump** (only after a disaster): `docker compose stop backend`, then
`docker compose exec -T db sh -c 'dropdb -U postgres course && createdb -U postgres course'`, then
`docker compose exec -T db pg_restore -U postgres -d course --no-owner < /var/backups/course/db/<file>.dump`, then `./start.sh`.

## 10. Nightly updates

New versions install themselves at night. You only decide **which** version: whatever the `release` branch on GitHub points at. Pushing to `master` deploys nothing.

**Releasing** (on your computer, after `./test.sh` **and `./e2e.sh`** pass and everything is pushed — the server does not run the browser tests unless `.env` has `UPDATE_BROWSER_TESTS=1`):

```bash
git push origin master:release
```

**What the server does at 05:00** (`deploy/update.sh`):

1. Asks GitHub whether `release` moved. If not, it stops.
2. Checks there are at least 4 GB free on the disk, then checks the new version out into a **separate folder** (`deploy/state/course-candidate`) and runs the tests there: unit and integration, plus browser tests when `UPDATE_BROWSER_TESTS=1` (~6 minutes on 2 cores, roughly twice that on 1). The running site is not touched; if anything fails, it stays exactly as it was.
3. Only then switches the real folder to the new version, builds it, tries the database upgrades in a transaction it rolls back, and saves `pre-deploy/<time>.dump`. A failure here also leaves the site as it was.
4. Starts the new version (a few seconds of downtime) and checks the site answers.
5. If it does not, it puts everything back by itself: the previous images (kept as `course-backend:previous` / `course-frontend:previous`), the previous code and, when the new version had already changed the database, the database from the dump taken a minute earlier.

A version that failed is never retried automatically — push a fixed one to `release` (or run `./deploy/update.sh --retry`).

**Where you see the result:** when the last update failed or was rolled back, the teacher sees a red «!» on the draft-count badge at the top right of the site; hovering it shows the step, the reason and the last lines of output. The full log of every run is in `deploy/state/logs/`. After a successful update the mark disappears.

**Setup, once:**

```bash
sudo timedatectl set-timezone Europe/Moscow   # cron times below are then Moscow time
crontab -e
```

Add (below the nightly backup line from step 9, so the off-server copy is taken first):

```
0 5 * * * /home/course/course/deploy/update.sh >/dev/null 2>&1
```

The server must be able to `git fetch` without a password (the deploy key from step 5), and the first deploy is always the manual `./start.sh` from step 8 — the nightly script refuses to run when the site is not up or when files in the project folder were edited by hand on the server. The schedule fits around the app's own jobs: 03:00 scheduled content publishing, 04:00 the app's daily backup, 04:30 the off-server copy, 05:00 the update.

**Undoing a release that installed fine but turns out to be wrong:**

```bash
cd ~/course && ./deploy/rollback.sh
```

It shows what is running and what it will return to, and asks before doing anything. If the bad version did not change the database structure, all data stays. If it did, the database goes back to the copy taken just before the update, and it says so — anything done on the site after the update is lost, which is why it is best done the same morning. The nightly update then skips that version until a new one is pushed to `release`.

## 11. Day-to-day

| Task | Command |
|---|---|
| Release a new version | on your computer: `git push origin master:release` — installed the next night |
| Install it right now | on the server: `./deploy/update.sh` (same checks, same automatic rollback) |
| Undo the last update | `./deploy/rollback.sh` |
| Why did last night's update fail? | hover the red «!» on the site, or `ls -t deploy/state/logs/ \| head -1` and read that file |
| See what the backend is doing | `docker compose logs backend --tail 50` |
| Restart everything | `docker compose restart` |
| Log **everyone** out (e.g. a password leaked) | put a new `AUTH_SECRET` in `.env`, then `docker compose up -d backend` |
| Disk space | `df -h` and `docker system df`; each successful update already prunes unused images and build cache older than 14 days |

---

## Security: what is in place

Fixed in this round (each has an automated test in `backend/tests/integration/test_security.py`):

| Problem | Severity | Fix |
|---|---|---|
| Any student could make themselves a teacher (`PATCH /users/me {"role":"teacher"}`), and change their password without the current one | **Critical** | The library's user-editing routes are removed; only the app's own checked routes remain |
| Next.js 15.3.3 had a remote-code-execution vulnerability (CVE-2025-55182) | **Critical** | Upgraded to 15.5.26 |
| Starlette / python-multipart had known vulnerabilities | High | FastAPI 0.141, Starlette 1.7, python-multipart 0.0.32; `pip-audit` is clean |
| Students' solution photos were downloadable by anyone, without logging in, at guessable addresses | High | All uploads require login; a student's files only for that student and the teacher |
| Reference solutions were downloadable before solving (guessable names) | High | Served only after the attempt is passed (exams: after submitting) — the same rule the page uses; images embedded in a condition stay open |
| Exam results returned the answer key before submitting | High | 403 until the student submits |
| An uploaded HTML/SVG file opened in a browser would have run as the site | High | Every upload is served with `Content-Security-Policy: sandbox` and `nosniff`; condition files may not be `.html/.htm/.js` |
| Unlimited password guessing | High | 10 failures lock that account for 15 min; 30 failures lock that IP address for 15 min |
| Login cookie was sent over plain HTTP | Medium | `Secure` over HTTPS, `HttpOnly`, `SameSite=Lax`; the whole site is HTTPS with HSTS |
| Forms or websockets on another site could act as a signed-in user | Medium | Writes and websocket connections from any other origin are refused |
| Kompege import could be tricked into fetching internal addresses (e.g. the database) | Medium | Only public internet addresses, re-checked after every redirect |
| API documentation (`/docs`) listed every route publicly | Low | Off unless `DOCS_ENABLED=1` |
| Committed default secrets / passwords (`AUTH_SECRET`, DB `12345`, teacher `teacher123`) | High | No defaults in compose; the backend refuses a weak or known secret over HTTPS; the teacher is created only on an empty database and never with the default password |
| The startup log printed the teacher's password; a leftover demo account `test`/`test` could be created | Medium | Removed |
| Containers ran as root | Medium | Backend runs as `app`, frontend as `node` |
| Backend, frontend and database ports reachable directly | Medium | Only Caddy is published; backend bound to `127.0.0.1` |
| No upload size limits | Low | 50 MB per request (2 GB for backup uploads), whiteboard messages 4 MB |
| Blocked accounts could still open websockets | Low | Refused |
| Lessons could be created for non-students | Low | 404 |
| Four dead public `/tasks` routes crashed with 500 | Low | Removed |

Found in the second, whole-app scan:

| Problem | Severity | Fix |
|---|---|---|
| **Python on the whiteboard ran with the viewer's session.** A student writes code in the shared editor; when the teacher presses Run, that code runs in the teacher's browser and could call the API as the teacher (reset passwords, create accounts, download backups) | **Critical** | The worker removes every network API once Pyodide has loaded, **and** Caddy serves it with its own policy that only allows fetching `/pyodide/`. Each layer was proven to block the API on its own |
| A student could rename themselves `../theory` (or `..`) and their next solution upload was written into another folder of the server | High | Names with `/`, `\`, control or invisible characters, or a leading dot are refused (rename, account creation), every solution folder is checked to stay inside `user-solutions/`, and the database refuses such names too |
| Logging out while viewing as a student left the teacher's session in the browser for 7 days — on a shared computer the next person could take it over | High | Logout clears both cookies |
| Hidden problems (or problems of hidden variations) could be read by id through `/api/problems/batch`, and answered — which then revealed their correct answers | Medium | Students get neither; the teacher and «acting for a student» are unaffected |
| In follow mode a student's client could send the teacher's browser to any website (e.g. a fake login page) | Medium | Only paths inside the site are relayed or followed, checked on both server and browser |
| A student could flood the whiteboard (unlimited objects of any size), point board images at outside trackers, or open unlimited sockets / send unlimited messages | Low | Up to 5,000 objects of 256 KB each, images only from the board's own uploads, 20 connections per board and per account, message-rate limits |

Also: new passwords must be at least 6 characters. **Existing shorter passwords keep working** — ask students to change theirs on `/account` if you want the rule to cover everyone.

## Risks that remain (accepted)

- **A stolen session stays valid for up to 7 days**, even after a password change or logout, because sessions are signed tokens rather than server-side records. The emergency brake is rotating `AUTH_SECRET` (logs everyone out). Keep the teacher password strong and unique — the teacher account can do everything, including downloading backups that contain every student's password hash.
- **The login lock can be triggered on purpose**: someone who knows a student's name can make 10 wrong attempts and lock that student out for 15 minutes. That is the trade-off for stopping password guessing.
- **Files in the theory, tooltip, problem-image and condition folders** are visible to every signed-in student, including files of content that is still hidden or in draft, if the student guesses the file name.
- **Personal data law (152-ФЗ):** hosting in Russia covers where the data lives. Formal obligations (notifying Роскомнадзор as a personal-data operator, a privacy policy, parental consent for minors) are outside what code can do — worth a short check with someone who knows the requirements.
- **Content the teacher writes is trusted.** Problem conditions and slides are shown as HTML without filtering (tooltips are filtered). A teacher pasting from a hostile page is covered by the browser's own paste cleaning, but anyone with the teacher password could plant a script for every student. Another reason the teacher password must be strong.
- **The app connects to Postgres as its superuser.** No SQL injection was found (every query is parameterised; the few table and column names built into SQL are fixed words), but a separate, less-privileged database user would limit the damage of one ever appearing.
- **Uploaded backup archives are trusted to be reasonable in size once unpacked** (teacher-only).
- `npm audit` still lists PostCSS inside Next.js. It only processes the project's own stylesheets at build time, so it is not reachable by users.
