export function generateOTP(length = 6) {
	return Math.floor(100000 + Math.random() * 900000).toString().slice(0, length);
}

export async function sendOTPByEmail(email, otp) {
	// Integrate Nodemailer / Twilio / SES
	console.log(`Sending OTP ${otp} to ${email}`);
}
