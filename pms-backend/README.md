# Performance Management System - Backend API

## Description
Backend API for the Performance Management System built with Node.js, Express, and MongoDB.

## Features
- JWT-based authentication
- Role-based access control (Admin/Manager/Employee)
- RESTful API endpoints
- MongoDB database integration
- Secure password hashing with bcrypt
- CORS enabled
- Request logging with Morgan
- Security headers with Helmet

## Prerequisites
- Node.js (v14 or higher)
- MongoDB (running instance)
- npm or yarn

## Installation

1. Navigate to the backend directory:
```bash
cd pms-backend
```

2. Install dependencies:
```bash
npm install
```

3. Configure environment variables:
   - Copy `.env` file and update the following:
     - `MONGODB_URI`: Your MongoDB connection string
     - `JWT_SECRET`: A secure secret key for JWT tokens
     - `PORT`: Server port (default: 5000)

## Environment Variables

Create a `.env` file with the following variables:

```env
PORT=5000
MONGODB_URI=mongodb://localhost:27017/PMS_db
JWT_SECRET=your_jwt_secret_key_here_change_in_production
JWT_EXPIRE=7d
NODE_ENV=development
FRONTEND_URL=http://localhost:3000
```

## Running the Server

### Development Mode
```bash
npm run dev
```

### Production Mode
```bash
npm start
```

The server will start on `http://localhost:5000`

## API Endpoints

### Authentication
- `POST /api/auth/register` - Register new user
- `POST /api/auth/login` - Login user
- `GET /api/auth/me` - Get current user (Protected)

### Users
- `GET /api/users` - Get all users (Protected)
- `GET /api/users/:id` - Get user by ID (Protected)
- `PUT /api/users/:id` - Update user (Protected/Admin)
- `DELETE /api/users/:id` - Delete user (Protected/Admin)
- `GET /api/users/department/:departmentId` - Get users by department (Protected)

### KRAs
- `GET /api/kras` - Get all KRAs (Protected)
- `GET /api/kras/:id` - Get KRA by ID (Protected)
- `POST /api/kras` - Create KRA (Protected/Admin)
- `PUT /api/kras/:id` - Update KRA (Protected/Admin)
- `DELETE /api/kras/:id` - Delete KRA (Protected/Admin)
- `GET /api/kras/department/:departmentId` - Get KRAs by department (Protected)

### KPIs
- `GET /api/kpis` - Get all KPIs (Protected)
- `GET /api/kpis/:id` - Get KPI by ID (Protected)
- `POST /api/kpis` - Create KPI (Protected/Admin)
- `PUT /api/kpis/:id` - Update KPI (Protected)
- `DELETE /api/kpis/:id` - Delete KPI (Protected/Admin)
- `PATCH /api/kpis/:id/progress` - Update KPI progress (Protected)
- `GET /api/kpis/user/:userId` - Get KPIs by user (Protected)

### Tasks
- `GET /api/tasks` - Get all tasks (Protected)
- `GET /api/tasks/:id` - Get task by ID (Protected)
- `POST /api/tasks` - Create task (Protected)
- `PUT /api/tasks/:id` - Update task (Protected)
- `DELETE /api/tasks/:id` - Delete task (Protected)
- `POST /api/tasks/:id/comments` - Add comment to task (Protected)
- `GET /api/tasks/user/:userId` - Get tasks by user (Protected)

### Departments
- `GET /api/departments` - Get all departments (Protected)
- `GET /api/departments/:id` - Get department by ID (Protected)
- `POST /api/departments` - Create department (Protected/Admin)
- `PUT /api/departments/:id` - Update department (Protected/Admin)
- `DELETE /api/departments/:id` - Delete department (Protected/Admin)

## Testing the API

You can test the API using:
1. Postman - Import the endpoints and test
2. cURL commands
3. Your frontend application

### Example Login Request:
```bash
curl -X POST http://localhost:5000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email": "anilgoyal@kananinternational.com", "password": "your_password"}'
```

## Database Schema

The application uses the following MongoDB collections:
- USERS - User information
- ROLES - User roles and permissions
- KRAS - Key Result Areas
- KPIS - Key Performance Indicators
- TASKS - Task management
- DEPARTMENTS - Department information

## Security

- Passwords are hashed using bcrypt
- JWT tokens for authentication
- Protected routes require valid JWT token
- Role-based access control for admin operations
- CORS enabled for frontend communication
- Helmet.js for security headers

## Error Handling

The API returns consistent error responses:
```json
{
  "success": false,
  "message": "Error message here"
}
```

## Success Responses

Successful responses follow this format:
```json
{
  "success": true,
  "data": {},
  "message": "Optional success message"
}
```

## Project Structure
```
pms-backend/
├── config/
│   └── database.js
├── controllers/
│   ├── authController.js
│   ├── userController.js
│   ├── kraController.js
│   ├── kpiController.js
│   ├── taskController.js
│   └── departmentController.js
├── middleware/
│   └── auth.js
├── models/
│   ├── User.js
│   ├── Role.js
│   ├── KRA.js
│   ├── KPI.js
│   ├── Task.js
│   └── Department.js
├── routes/
│   ├── authRoutes.js
│   ├── userRoutes.js
│   ├── kraRoutes.js
│   ├── kpiRoutes.js
│   ├── taskRoutes.js
│   └── departmentRoutes.js
├── utils/
│   └── generateToken.js
├── .env
├── .gitignore
├── package.json
├── README.md
└── server.js
```

## License

Proprietary - Kanan International