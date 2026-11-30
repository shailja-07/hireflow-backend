
const dashboardService = require("../services/dashboardService");

const getDashboard = async (req, res) => {
  const dashboard = await dashboardService.getDashboard();

  return res.status(200).json({
    success: true,
    data: dashboard
  });
};

module.exports = {
  getDashboard
};
