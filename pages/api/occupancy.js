// A simple global server variable to keep track of the latest live ML count
let liveOccupancyCount = 0;

export default function handler(req, res) {
  if (req.method === 'POST') {
    const { count } = req.body;
    liveOccupancyCount = count;
    return res.status(200).json({ success: true, occupancy: liveOccupancyCount });
  }
  
  if (req.method === 'GET') {
    return res.status(200).json({ occupancy: liveOccupancyCount });
  }
}