<p align="center"><img src="public/favicon.svg" alt="" width="54" height="54"></p>
<h1 align="center">G11 LMS · Frontend</h1>
<p align="center">A self-hosted learning platform from CO3103 Group 11</p>
<p align="center">
  <a href="https://github.com/henpham1412/co3103-g11-frontend/actions/workflows/ci.yml"><img src="https://github.com/henpham1412/co3103-g11-frontend/actions/workflows/ci.yml/badge.svg?branch=main" alt="CI on main"></a>
  <img src="https://img.shields.io/badge/React-19-374151" alt="React 19">
  <a href="https://github.com/henpham1412/co3103-g11-lms-instance/releases/tag/v1.0.0"><img src="https://img.shields.io/badge/G11_LMS-v1.0.0-226962" alt="G11 LMS release v1.0.0"></a>
</p>

<p align="center">
  <a href="https://github.com/henpham1412/co3103-g11-central-identity">Central Identity</a> ·
  <a href="https://github.com/henpham1412/co3103-g11-lms-instance">LMS Instance</a> ·
  <a href="https://github.com/henpham1412/co3103-g11-frontend">Frontend</a>
</p>

The Frontend serves the Student, Tutor and Administrator workspaces and the Central Identity sign-in, recovery and profile pages. The accepted production deployment is [G11 LMS v1.0.0](https://github.com/henpham1412/co3103-g11-lms-instance/releases/tag/v1.0.0) at [g11lms.app](https://g11lms.app). It uses digest-pinned Linux/amd64 images. The owner controls HTTPS access for demonstrations.

<p align="center">
  <img src="docs/images/production-sign-in.png" width="850" alt="G11 LMS production sign-in with empty fields"><br>
  <em>Production sign-in through the HTTPS edge.</em>
</p>

## Workspaces

| Role | Implemented experience |
| --- | --- |
| Student | Class discovery and enrollment, syllabus and materials, quizzes, PDF submissions, feedback, progress, Adaptive Learning cards, discussions and notifications |
| Tutor | Class and membership management, course content, assessment configuration and grading, and student mastery summaries |
| Administrator | Local access management, content moderation, operational reports, and audit logs |

The separate Central Identity and LMS clients use same-origin `/identity/api/v1` and `/lms/api/v1` routes in the containerized stack. Browser route guards guide navigation. The backends enforce the authorization policy. [Architecture and component boundaries](https://github.com/henpham1412/co3103-g11-lms-instance)

## Develop or run locally

| Layer | Technology |
| --- | --- |
| UI | React 19, TypeScript, React Router 7, Ant Design 6, Axios and Vite 8 |
| Development | Node.js 22.12+ and npm; Node.js 24 in CI and the container build |
| Production | Compiled SPA served by unprivileged Nginx behind the external HTTPS edge |

Use the [shared Docker Quick Start](https://github.com/henpham1412/co3103-g11-lms-instance/blob/1d5e3c72ea50c94a0f98be170000735cfadce2e1/docs/deployment-and-demo-guide.md#3-fresh-local-deployment) for an integrated local stack. Use the [Frontend developer guide](docs/frontend-development.md) and [`.env.example`](.env.example) for Vite development against local backends. Build-time `VITE_` configuration is visible to the browser.

## Documentation and verified evidence

- [Authentication, recovery and profile contracts](docs/fe-2-contracts.md) and [student progress](docs/fe-8-progress.md)
- [Student recommendation cards](docs/fe-9-student-recommendation.md) and [Tutor mastery](docs/fe-9-tutor-mastery.md)
- [Administrator foundations](docs/fe12-admin-foundation.md) and [integrated local demo setup](https://github.com/henpham1412/co3103-g11-lms-instance/blob/1d5e3c72ea50c94a0f98be170000735cfadce2e1/docs/deployment-and-demo-guide.md)
- [Exact-main Frontend CI](https://github.com/henpham1412/co3103-g11-frontend/actions/runs/47633273042) passed on attempt 2. The [production acceptance archive](https://github.com/henpham1412/co3103-g11-lms-instance/releases/download/v1.0.0/PRODUCTION_FINAL_ACCEPTANCE_20261208.zip) covers trusted HTTPS and actual role journeys, including a quiz, PDF upload, grade and learner readback.

Frontend tests cover UI behavior and integration contracts with fixtures. Trusted browser and backend behavior is recorded separately in the production evidence. Activity navigation in a live demo works best from the in-app syllabus or assessment history.
