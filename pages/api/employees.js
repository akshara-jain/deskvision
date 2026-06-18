import fs from 'fs';
import path from 'path';

const dataFilePath = path.join(process.cwd(), 'data', 'employees.json');

export default function handler(req, res) {
  if (req.method === 'GET') {
    // Read data from our local database file
    const fileData = fs.readFileSync(dataFilePath, 'utf-8');
    const employees = JSON.parse(fileData);
    return res.status(200).json(employees);
  }

  if (req.method === 'POST') {
    // Add a new employee dynamically sent from the website
    const fileData = fs.readFileSync(dataFilePath, 'utf-8');
    const employees = JSON.parse(fileData);
    
    const newEmployee = req.body;
    employees.push(newEmployee);
    
    // Save it back to our local database permanently
    fs.writeFileSync(dataFilePath, JSON.stringify(employees, null, 2));
    return res.status(201).json({ message: 'Employee added successfully!', data: newEmployee });
  }

  res.setHeader('Allow', ['GET', 'POST']);
  res.status(405).end(`Method ${req.method} Not Allowed`);
}