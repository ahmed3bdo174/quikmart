const asyncHandler = require("../../utils/asyncHandler");
const supportService = require("./support.service");

const submit = asyncHandler(async (req, res) => {
  await supportService.sendRequest(req.body);
  res.status(201).json({
    status: "success",
    data: { message: "Your support request has been sent." },
  });
});

module.exports = { submit };
