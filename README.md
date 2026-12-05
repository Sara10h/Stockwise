
# Stockwise

Stockwise is a warehouse inventory management application designed to help manage products, suppliers, incoming and outgoing stock, batches, and inventory transactions.

## Features

- Inventory dashboard
- Product and supplier management
- Stock-in and stock-out recording
- Inventory batch management
- FIFO/FEFO stock issuing
- Expiration monitoring
- Transaction history and reports
- Excel report export
- Indonesian and English language support
- Light and dark modes

## Technologies

- HTML, CSS, and JavaScript
- Node.js and Express
- MySQL

## Project Structure

```text
STOCKWISE/
├── DATABASE/
├── backend/
├── index.html
├── script.js
├── style.css
├── report-export.js
├── .gitignore
└── README.md
```

## Requirements

Before running the application, make sure you have:

- Node.js and npm
- MySQL Server
- A modern web browser

## How to Run

### 1. Set Up the Database

Create a database named `stockwise_db` in MySQL.

Run the SQL scripts in the `DATABASE` folder as needed to create or update the database structure.

### 2. Configure the Backend

Open the `backend` folder and create a `.env` file based on your local database configuration. Do not upload the `.env` file or share your database credentials.

Make sure the database configuration matches your local MySQL setup.

### 3. Install Backend Dependencies

From the terminal, navigate to the backend folder:

```bash
cd backend
npm install
```

### 4. Start the Backend

```bash
node server.js
```

By default, the backend runs at:

```text
http://localhost:3000
```

### 5. Open the Frontend

Open `index.html` using the Live Server extension in Visual Studio Code, or serve the frontend using another local development server.

Make sure the backend and MySQL are running for API-dependent features to work.

## Notes

- The `.env` files and `node_modules` folders are not included in this repository.
- This repository contains source code for learning and demonstration purposes.
- To run the application on another computer, configure its local database and environment settings.

## Repository

[https://github.com/Sara10h/Stockwise](https://github.com/Sara10h/Stockwise)
