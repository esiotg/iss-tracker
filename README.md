# ISS Tracker

A Full Stack web application for tracking the International Space Station (ISS) in real time.
The project retrieves live orbital data from an external API and provides a foundation for visualizing the ISS position and orbital information.

## About

ISS Tracker is a project developed to explore Full Stack web development, API integration, backend architecture, and frontend development.
The application uses the [Where The ISS At API](https://wheretheiss.at/) to retrieve information about the International Space Station.

## Technologies

### Backend
- Node.js
- TypeScript
- NestJS
- REST API

### Frontend
- To be documented.

## Project Structure

```text
iss-tracker/
├── backend/
│   ├── src/
│   │   ├── iss/
│   │   ├── app.module.ts
│   │   ├── app.controller.ts
│   │   ├── app.service.ts
│   │   └── main.ts
│   ├── test/
│   └── package.json
│
├── frontend/
│   └── ...
│
└── README.md
```

## Getting Started

### Prerequisites

- Node.js
- npm
- Git

### 1. Clone the repository

```bash
git clone <REPOSITORY_URL>
cd iss-tracker
```

### 2. Backend Setup

Navigate to the backend directory:

```bash
cd backend
```

Install dependencies:

```bash
npm install
```

Start the development server:

```bash
npm run start:dev
```

The backend will be available at:

```text
http://localhost:3000
```

### 3. API Endpoint

The ISS position endpoint is:

```http
GET /iss/position
```

Example response:

```json
{
  "latitude": -12.5,
  "longitude": 45.2,
  "altitude": 420.1,
  "velocity": 27500,
  "timestamp": 1796000000
}
```

*Example values only.*

## Data Source

ISS orbital information is retrieved through:

[Where The ISS At API](https://wheretheiss.at/)

Satellite identifier: `25544` (International Space Station).

## Roadmap

- [x] Initialize NestJS backend.
- [x] Implement ISS position endpoint.
- [ ] Complete frontend development.
- [ ] Integrate frontend with backend.
- [ ] Implement interactive ISS visualization.
- [ ] Deploy the application.

## 👨‍💻 Author

Developed by [esiotg](https://github.com/esiotg).

---

*Built as a learning project focused on Full Stack web development.*
