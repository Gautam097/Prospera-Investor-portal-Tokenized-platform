import { convertUTCToTimezone } from "../../../utils/index.js";

export async function createRegistrationEmailOtpTemplate(otp, expiresAt, timezone) {
	const formattedExpiry = convertUTCToTimezone(expiresAt, timezone);

	const message = `Your One-Time Password (OTP) is ${otp}. It is valid until ${formattedExpiry}.`;

	return {
		subject: 'Your Registration OTP Code',
		textBody: message,
		htmlBody: `
        <!DOCTYPE html>
        <html>
			<head>
				<style>
					p{
						margin: 0;
						font-size: 14px;
						line-height: 24px;
						font-weight: 400;
						color: #000;
					}
					p + p{
						margin-top: 15px;
					}
				</style>
			</head>
		<body style="background-color: #F6F8FC;">
			<table style="width: 100%; max-width:800px;margin:50px auto 10px;background-color:#FAFAFA;border: 1px solid #ccc; border-collapse: collapse; border-spacing: 0; font-family: 'Roboto', 'Arial',serif;font-size:100%;font-weight:400;line-height:1.4;color:#000;">
				<tbody>
					<!--Template Header Start -->
					<tr>
						<td style="width: 100%; border-bottom: 1px solid #ccc; background-color: #005C4D; padding: 15px 0;">
							<table style="width: 100%; border-collapse: collapse;">
								<tr>
									<td style="width: 100%; text-align:center;">
										<a href="javascript:;" style="display: inline-block;"><img src="https://prosphera-assets.s3.us-east-1.amazonaws.com/email-template/prospera-logo-white.png" style="width:180px; height:auto;"></a>
									</td>
								</tr>
							</table>
						</td>
					</tr>
					<!--Template Header End -->
					
					<tr>
						<td style="width: 100%; padding: 30px 50px; text-align: center;">
							<p style="font-size: 32px; font-weight: bold; line-height: 1.4; color: #005C4D; margin: 0;">
								Complete Your Registration
							</p>
							<p>Use the following <b>OTP</b> to verify your email address:/p>
						</td>
					</tr>
					<tr>
						<td style="width: 100%; text-align:center; padding: 10px 50px;">
							<img src="https://prosphera-assets.s3.us-east-1.amazonaws.com/email-template/otp-media.png" style="max-width: 450px; height: auto;">
						</td>
					</tr>

					<tr>
						<td style="width: 100%; text-align:center; padding: 10px 50px; padding-top: 30px;">
							<table style="width: 350px; border-collapse: collapse; margin: 0 auto;">
								<tr>
									<td style="background-color: #fff; padding: 10px 40px; border: 1px solid #D9D9D9;">
										<div style="font-size: 36px; font-weight: bold; color:#000; text-align: center;">
											 ${otp}
										</div>
									</td>    
								</tr>
							</table>
						</td>
					</tr>

					<tr>
						<td style="width: 100%; padding: 20px 50px; text-align: center;">
							<table style="width: 100%; border-collapse: collapse; text-align: center; margin: 0 auto;">
								<tr>
									<td style="width: 100%;">
										<p>
											This <b>OTP</b> is valid until <b>${formattedExpiry}</b>. <br/> Please do not share it with anyone.
										</p>
									</td>
								</tr>
							</table>
						</td>
					</tr>
					<!--Seperator-->
					<tr>
						<td style="width: 100%; margin: 0 auto; padding: 0 50px;">
							<span style="display:block; margin:0 auto; background: #d9d9d9; height: 1px; width: 75%;"></span>
						</td>
					</tr>

					<tr>
						<td style="width: 100%; padding: 30px 50px; text-align: center;">
							<p>If you didn’t request this OTP, please ignore this email.</p>
						</td>
					</tr>

					 <!--Template Footer Start -->
            <tr>
                <td style="width: 100%; padding: 15px 15px; background-color: #F3F0E5;">
                    <ul style="margin: 0; padding: 0; list-style: none;">
                        <li style="display: inline-block; line-height: 1; padding: 0 15px; border-right: 1px solid #426474;"><a href="javascript:;" style="text-decoration: none; font-size:14px; color: #426474;">Privacy Policy</a></li>
                        <li style="display: inline-block; line-height: 1; padding: 0 15px; border-right: 1px solid #426474;"><a href="javascript:;" style="text-decoration: none; font-size:14px; color: #426474;">Help Center</a></li>
                        <li style="display: inline-block; line-height: 1; padding: 0 15px;"><a href="javascript:;" style="text-decoration: none; font-size:14px; color: #426474;">Terms of service</a></li>
                    </ul>
                </td>
            </tr>    
            <tr>
                <td style="width: 100%; padding: 0; background-color: #005C4D;">
                    <table style="width: 100%; border-collapse: collapse;">
                        <tbody><tr>
                            <td style="width: 60%; text-align: left; padding: 15px;">
                                <table style="width: 100%; margin: 0 auto;">
                                    <tbody><tr>
                                        <td style="width: 100%;">
                                            <p style="font-size: 14px; font-weight: 400; line-height: 24px; color: #fff; margin: 0;"> © copyright 2025 <a href="javascript:;" style="color:#fff; text-decoration: underline;">prospera.com</a> All Rights Reserved</p>
                                        </td>
                                    </tr>
                                </tbody></table>
                            </td>
                            <td style="width: 40%;">
                                
                            </td>
                        </tr>
                    </tbody></table>
                </td>
            </tr>
            <!--Template Footer End -->
				</tbody>
			</table>
		</body>
		</html>
    `,
	};
}

export async function createLoginOtpTemplate(otp, expiresAt, timezone) {
	const formattedExpiry = convertUTCToTimezone(expiresAt, timezone);

	const message = `Your Login OTP is ${otp}. It is valid until ${formattedExpiry}.`;

	return {
		subject: 'Your Login OTP Code',
		textBody: message,
		htmlBody: `
		<!DOCTYPE html>
		<html>
			<head>
				<meta charset="UTF-8" />
				<title>Login OTP</title>
			</head>
			<body style="font-family: Arial, sans-serif; background-color: #f9f9f9; padding: 20px;">
				<div style="max-width: 600px; margin: auto; background: #fff; border-radius: 8px; padding: 30px; box-shadow: 0 2px 4px rgba(0,0,0,0.1);">
					<h2 style="color: #2c3e50;">Login Verification</h2>
					<p style="font-size: 16px; color: #333;">
						Use the following OTP to complete your login:
					</p>
					<p style="font-size: 28px; font-weight: bold; color: #007BFF; margin: 20px 0;">
						${otp}
					</p>
					<p style="font-size: 14px; color: #555;">
						This OTP is valid until <strong>${formattedExpiry}</strong>.
						Please do not share it with anyone.
					</p>
					<hr style="margin: 30px 0;" />
					<p style="font-size: 14px; color: #999;">If you did not request this login, please secure your account.</p>
					<p style="font-size: 14px; margin-top: 30px;">Best regards,<br /><strong>The Team</strong></p>
				</div>
			</body>
		</html>

        <html>
			<head>
				<style>
					p{
						margin: 0;
						font-size: 14px;
						line-height: 24px;
						font-weight: 400;
						color: #000;
					}
					p + p{
						margin-top: 15px;
					}
				</style>
			</head>
		<body style="background-color: #F6F8FC;">
			<table style="width: 100%; max-width:800px;margin:50px auto 10px;background-color:#FAFAFA;border: 1px solid #ccc; border-collapse: collapse; border-spacing: 0; font-family: 'Roboto', 'Arial',serif;font-size:100%;font-weight:400;line-height:1.4;color:#000;">
				<tbody>
					<!--Template Header Start -->
					<tr>
						<td style="width: 100%; border-bottom: 1px solid #ccc; background-color: #005C4D; padding: 15px 0;">
							<table style="width: 100%; border-collapse: collapse;">
								<tr>
									<td style="width: 100%; text-align:center;">
										<a href="javascript:;" style="display: inline-block;"><img src="https://prosphera-assets.s3.us-east-1.amazonaws.com/email-template/prospera-logo-white.png" style="width:180px; height:auto;"></a>
									</td>
								</tr>
							</table>
						</td>
					</tr>
					<!--Template Header End -->
					
					<tr>
						<td style="width: 100%; padding: 30px 50px; text-align: center;">
							<p style="font-size: 32px; font-weight: bold; line-height: 1.4; color: #005C4D; margin: 0;">
								Login Verification
							</p>
							<p>Use the following <b>OTP</b> to complete your login:</p>
						</td>
					</tr>
					<tr>
						<td style="width: 100%; text-align:center; padding: 10px 50px;">
							<img src="https://prosphera-assets.s3.us-east-1.amazonaws.com/email-template/otp-media.png" style="max-width: 450px; height: auto;">
						</td>
					</tr>

					<tr>
						<td style="width: 100%; text-align:center; padding: 10px 50px; padding-top: 30px;">
							<table style="width: 350px; border-collapse: collapse; margin: 0 auto;">
								<tr>
									<td style="background-color: #fff; padding: 10px 40px; border: 1px solid #D9D9D9;">
										<div style="font-size: 36px; font-weight: bold; color:#000; text-align: center;">
											${otp}
										</div>
									</td>    
								</tr>
							</table>
						</td>
					</tr>

					<tr>
						<td style="width: 100%; padding: 20px 50px; text-align: center;">
							<table style="width: 100%; border-collapse: collapse; text-align: center; margin: 0 auto;">
								<tr>
									<td style="width: 100%;">
										<p>
											This <b>OTP</b> is valid until <b>${formattedExpiry}</b>. <br/> Please do not share it with anyone.
										</p>
									</td>
								</tr>
							</table>
						</td>
					</tr>
					<!--Seperator-->
					<tr>
						<td style="width: 100%; margin: 0 auto; padding: 0 50px;">
							<span style="display:block; margin:0 auto; background: #d9d9d9; height: 1px; width: 75%;"></span>
						</td>
					</tr>

					<tr>
						<td style="width: 100%; padding: 30px 50px; text-align: center;">
							<p>If you did not request this login, please secure your account.</p>
						</td>
					</tr>

					 <!--Template Footer Start -->
            <tr>
                <td style="width: 100%; padding: 15px 15px; background-color: #F3F0E5;">
                    <ul style="margin: 0; padding: 0; list-style: none;">
                        <li style="display: inline-block; line-height: 1; padding: 0 15px; border-right: 1px solid #426474;"><a href="javascript:;" style="text-decoration: none; font-size:14px; color: #426474;">Privacy Policy</a></li>
                        <li style="display: inline-block; line-height: 1; padding: 0 15px; border-right: 1px solid #426474;"><a href="javascript:;" style="text-decoration: none; font-size:14px; color: #426474;">Help Center</a></li>
                        <li style="display: inline-block; line-height: 1; padding: 0 15px;"><a href="javascript:;" style="text-decoration: none; font-size:14px; color: #426474;">Terms of service</a></li>
                    </ul>
                </td>
            </tr>    
            <tr>
                <td style="width: 100%; padding: 0; background-color: #005C4D;">
                    <table style="width: 100%; border-collapse: collapse;">
                        <tbody><tr>
                            <td style="width: 60%; text-align: left; padding: 15px;">
                                <table style="width: 100%; margin: 0 auto;">
                                    <tbody><tr>
                                        <td style="width: 100%;">
                                            <p style="font-size: 14px; font-weight: 400; line-height: 24px; color: #fff; margin: 0;"> © copyright 2025 <a href="javascript:;" style="color:#fff; text-decoration: underline;">prospera.com</a> All Rights Reserved</p>
                                        </td>
                                    </tr>
                                </tbody></table>
                            </td>
                            <td style="width: 40%;">
                                
                            </td>
                        </tr>
                    </tbody></table>
                </td>
            </tr>
            <!--Template Footer End -->
				</tbody>
			</table>
		</body>
		</html>
		`,
	};
}

export async function createForgotPasswordOtpTemplate(otp, expiresAt, timezone) {
	const formattedExpiry = convertUTCToTimezone(expiresAt, timezone);

	const message = `Your OTP to reset your password is ${otp}. It is valid until ${formattedExpiry}.`;

	return {
		subject: 'Reset Password OTP Code',
		textBody: message,
		htmlBody: `
		<!DOCTYPE html>
        <html>
			<head>
				<style>
					p{
						margin: 0;
						font-size: 14px;
						line-height: 24px;
						font-weight: 400;
						color: #000;
					}
					p + p{
						margin-top: 15px;
					}
				</style>
			</head>
		<body style="background-color: #F6F8FC;">
			<table style="width: 100%; max-width:800px;margin:50px auto 10px;background-color:#FAFAFA;border: 1px solid #ccc; border-collapse: collapse; border-spacing: 0; font-family: 'Roboto', 'Arial',serif;font-size:100%;font-weight:400;line-height:1.4;color:#000;">
				<tbody>
					<!--Template Header Start -->
					<tr>
						<td style="width: 100%; border-bottom: 1px solid #ccc; background-color: #005C4D; padding: 15px 0;">
							<table style="width: 100%; border-collapse: collapse;">
								<tr>
									<td style="width: 100%; text-align:center;">
										<a href="javascript:;" style="display: inline-block;"><img src="https://prosphera-assets.s3.us-east-1.amazonaws.com/email-template/prospera-logo-white.png" style="width:180px; height:auto;"></a>
									</td>
								</tr>
							</table>
						</td>
					</tr>
					<!--Template Header End -->
					
					<tr>
						<td style="width: 100%; padding: 30px 50px; text-align: center;">
							<p style="font-size: 32px; font-weight: bold; line-height: 1.4; color: #005C4D; margin: 0;">
								Reset Your Password
							</p>
							<p>Use the following <b>OTP</b> to reset your password:</p>
						</td>
					</tr>
					<tr>
						<td style="width: 100%; text-align:center; padding: 10px 50px;">
							<img src="https://prosphera-assets.s3.us-east-1.amazonaws.com/email-template/otp-media.png" style="max-width: 450px; height: auto;">
						</td>
					</tr>

					<tr>
						<td style="width: 100%; text-align:center; padding: 10px 50px; padding-top: 30px;">
							<table style="width: 350px; border-collapse: collapse; margin: 0 auto;">
								<tr>
									<td style="background-color: #fff; padding: 10px 40px; border: 1px solid #D9D9D9;">
										<div style="font-size: 36px; font-weight: bold; color:#000; text-align: center;">
											${otp}
										</div>
									</td>    
								</tr>
							</table>
						</td>
					</tr>

					<tr>
						<td style="width: 100%; padding: 20px 50px; text-align: center;">
							<table style="width: 100%; border-collapse: collapse; text-align: center; margin: 0 auto;">
								<tr>
									<td style="width: 100%;">
										<p>
											This <b>OTP</b> is valid until <b>${formattedExpiry}</b>. <br/> Please do not share it with anyone.
										</p>
									</td>
								</tr>
							</table>
						</td>
					</tr>
					<!--Seperator-->
					<tr>
						<td style="width: 100%; margin: 0 auto; padding: 0 50px;">
							<span style="display:block; margin:0 auto; background: #d9d9d9; height: 1px; width: 75%;"></span>
						</td>
					</tr>

					<tr>
						<td style="width: 100%; padding: 30px 50px; text-align: center;">
							<p>If you did not request a password reset, please ignore this email.</p>
						</td>
					</tr>

					 <!--Template Footer Start -->
            <tr>
                <td style="width: 100%; padding: 15px 15px; background-color: #F3F0E5;">
                    <ul style="margin: 0; padding: 0; list-style: none;">
                        <li style="display: inline-block; line-height: 1; padding: 0 15px; border-right: 1px solid #426474;"><a href="javascript:;" style="text-decoration: none; font-size:14px; color: #426474;">Privacy Policy</a></li>
                        <li style="display: inline-block; line-height: 1; padding: 0 15px; border-right: 1px solid #426474;"><a href="javascript:;" style="text-decoration: none; font-size:14px; color: #426474;">Help Center</a></li>
                        <li style="display: inline-block; line-height: 1; padding: 0 15px;"><a href="javascript:;" style="text-decoration: none; font-size:14px; color: #426474;">Terms of service</a></li>
                    </ul>
                </td>
            </tr>    
            <tr>
                <td style="width: 100%; padding: 0; background-color: #005C4D;">
                    <table style="width: 100%; border-collapse: collapse;">
                        <tbody><tr>
                            <td style="width: 60%; text-align: left; padding: 15px;">
                                <table style="width: 100%; margin: 0 auto;">
                                    <tbody><tr>
                                        <td style="width: 100%;">
                                            <p style="font-size: 14px; font-weight: 400; line-height: 24px; color: #fff; margin: 0;"> © copyright 2025 <a href="javascript:;" style="color:#fff; text-decoration: underline;">prospera.com</a> All Rights Reserved</p>
                                        </td>
                                    </tr>
                                </tbody></table>
                            </td>
                            <td style="width: 40%;">
                                
                            </td>
                        </tr>
                    </tbody></table>
                </td>
            </tr>
            <!--Template Footer End -->
				</tbody>
			</table>
		</body>
		</html>
		`,
	};
}

export async function createPasswordResetOtpTemplate(otp, expiresAt, timezone) {
	const formattedExpiry = convertUTCToTimezone(expiresAt, timezone);

	const message = `You requested to reset your password. Confirm the change using the OTP: ${otp}. It is valid until ${formattedExpiry}.`;

	return {
		subject: 'Confirm Your Password Reset OTP',
		textBody: message,
		htmlBody: `
		<!DOCTYPE html>
        <html>
			<head>
				<style>
					p{
						margin: 0;
						font-size: 14px;
						line-height: 24px;
						font-weight: 400;
						color: #000;
					}
					p + p{
						margin-top: 15px;
					}
				</style>
			</head>
		<body style="background-color: #F6F8FC;">
			<table style="width: 100%; max-width:800px;margin:50px auto 10px;background-color:#FAFAFA;border: 1px solid #ccc; border-collapse: collapse; border-spacing: 0; font-family: 'Roboto', 'Arial',serif;font-size:100%;font-weight:400;line-height:1.4;color:#000;">
				<tbody>
					<!--Template Header Start -->
					<tr>
						<td style="width: 100%; border-bottom: 1px solid #ccc; background-color: #005C4D; padding: 15px 0;">
							<table style="width: 100%; border-collapse: collapse;">
								<tr>
									<td style="width: 100%; text-align:center;">
										<a href="javascript:;" style="display: inline-block;"><img src="https://prosphera-assets.s3.us-east-1.amazonaws.com/email-template/prospera-logo-white.png" style="width:180px; height:auto;"></a>
									</td>
								</tr>
							</table>
						</td>
					</tr>
					<!--Template Header End -->
					
					<tr>
						<td style="width: 100%; padding: 30px 50px; text-align: center;">
							<p style="font-size: 32px; font-weight: bold; line-height: 1.4; color: #005C4D; margin: 0;">
								Confirm Password Change
							</p>
							<p>Use the following <b>OTP</b> to confirm your password change:</p>
						</td>
					</tr>
					<tr>
						<td style="width: 100%; text-align:center; padding: 10px 50px;">
							<img src="https://prosphera-assets.s3.us-east-1.amazonaws.com/email-template/otp-media.png" style="max-width: 450px; height: auto;">
						</td>
					</tr>

					<tr>
						<td style="width: 100%; text-align:center; padding: 10px 50px; padding-top: 30px;">
							<table style="width: 350px; border-collapse: collapse; margin: 0 auto;">
								<tr>
									<td style="background-color: #fff; padding: 10px 40px; border: 1px solid #D9D9D9;">
										<div style="font-size: 36px; font-weight: bold; color:#000; text-align: center;">
											${otp}
										</div>
									</td>    
								</tr>
							</table>
						</td>
					</tr>

					<tr>
						<td style="width: 100%; padding: 20px 50px; text-align: center;">
							<table style="width: 100%; border-collapse: collapse; text-align: center; margin: 0 auto;">
								<tr>
									<td style="width: 100%;">
										<p>
											This <b>OTP</b> is valid until <b>${formattedExpiry}</b>. <br/> Please do not share it with anyone.
										</p>
									</td>
								</tr>
							</table>
						</td>
					</tr>
					<!--Seperator-->
					<tr>
						<td style="width: 100%; margin: 0 auto; padding: 0 50px;">
							<span style="display:block; margin:0 auto; background: #d9d9d9; height: 1px; width: 75%;"></span>
						</td>
					</tr>

					<tr>
						<td style="width: 100%; padding: 30px 50px; text-align: center;">
							<p>If you did not initiate this password reset, your current password is still safe.</p>
						</td>
					</tr>

					 <!--Template Footer Start -->
            <tr>
                <td style="width: 100%; padding: 15px 15px; background-color: #F3F0E5;">
                    <ul style="margin: 0; padding: 0; list-style: none;">
                        <li style="display: inline-block; line-height: 1; padding: 0 15px; border-right: 1px solid #426474;"><a href="javascript:;" style="text-decoration: none; font-size:14px; color: #426474;">Privacy Policy</a></li>
                        <li style="display: inline-block; line-height: 1; padding: 0 15px; border-right: 1px solid #426474;"><a href="javascript:;" style="text-decoration: none; font-size:14px; color: #426474;">Help Center</a></li>
                        <li style="display: inline-block; line-height: 1; padding: 0 15px;"><a href="javascript:;" style="text-decoration: none; font-size:14px; color: #426474;">Terms of service</a></li>
                    </ul>
                </td>
            </tr>    
            <tr>
                <td style="width: 100%; padding: 0; background-color: #005C4D;">
                    <table style="width: 100%; border-collapse: collapse;">
                        <tbody><tr>
                            <td style="width: 60%; text-align: left; padding: 15px;">
                                <table style="width: 100%; margin: 0 auto;">
                                    <tbody><tr>
                                        <td style="width: 100%;">
                                            <p style="font-size: 14px; font-weight: 400; line-height: 24px; color: #fff; margin: 0;"> © copyright 2025 <a href="javascript:;" style="color:#fff; text-decoration: underline;">prospera.com</a> All Rights Reserved</p>
                                        </td>
                                    </tr>
                                </tbody></table>
                            </td>
                            <td style="width: 40%;">
                                
                            </td>
                        </tr>
                    </tbody></table>
                </td>
            </tr>
            <!--Template Footer End -->
				</tbody>
			</table>
		</body>
		</html>
		`,
	};
}

export async function createMfaUpdateOtpTemplate(otp, expiresAt, timezone) {
	const formattedExpiry = convertUTCToTimezone(expiresAt, timezone);

	const message = `You requested to reset your MFA Device. Confirm the change using the OTP: ${otp}. It is valid until ${formattedExpiry}.`;

	return {
		subject: 'Confirm Your MFA Device Reset OTP',
		textBody: message,
		htmlBody: `
		<!DOCTYPE html>
        <html>
			<head>
				<style>
					p{
						margin: 0;
						font-size: 14px;
						line-height: 24px;
						font-weight: 400;
						color: #000;
					}
					p + p{
						margin-top: 15px;
					}
				</style>
			</head>
		<body style="background-color: #F6F8FC;">
			<table style="width: 100%; max-width:800px;margin:50px auto 10px;background-color:#FAFAFA;border: 1px solid #ccc; border-collapse: collapse; border-spacing: 0; font-family: 'Roboto', 'Arial',serif;font-size:100%;font-weight:400;line-height:1.4;color:#000;">
				<tbody>
					<!--Template Header Start -->
					<tr>
						<td style="width: 100%; border-bottom: 1px solid #ccc; background-color: #005C4D; padding: 15px 0;">
							<table style="width: 100%; border-collapse: collapse;">
								<tr>
									<td style="width: 100%; text-align:center;">
										<a href="javascript:;" style="display: inline-block;"><img src="https://prosphera-assets.s3.us-east-1.amazonaws.com/email-template/prospera-logo-white.png" style="width:180px; height:auto;"></a>
									</td>
								</tr>
							</table>
						</td>
					</tr>
					<!--Template Header End -->
					
					<tr>
						<td style="width: 100%; padding: 30px 50px; text-align: center;">
							<p style="font-size: 32px; font-weight: bold; line-height: 1.4; color: #005C4D; margin: 0;">
								Confirm MFA Device Change
							</p>
							<p>Use the following <b>OTP</b> to confirm your MFA device change::</p>
						</td>
					</tr>
					<tr>
						<td style="width: 100%; text-align:center; padding: 10px 50px;">
							<img src="https://prosphera-assets.s3.us-east-1.amazonaws.com/email-template/otp-media.png" style="max-width: 450px; height: auto;">
						</td>
					</tr>

					<tr>
						<td style="width: 100%; text-align:center; padding: 10px 50px; padding-top: 30px;">
							<table style="width: 350px; border-collapse: collapse; margin: 0 auto;">
								<tr>
									<td style="background-color: #fff; padding: 10px 40px; border: 1px solid #D9D9D9;">
										<div style="font-size: 36px; font-weight: bold; color:#000; text-align: center;">
											${otp}
										</div>
									</td>    
								</tr>
							</table>
						</td>
					</tr>

					<tr>
						<td style="width: 100%; padding: 20px 50px; text-align: center;">
							<table style="width: 100%; border-collapse: collapse; text-align: center; margin: 0 auto;">
								<tr>
									<td style="width: 100%;">
										<p>
											This <b>OTP</b> is valid until <b>${formattedExpiry}</b>. <br/> Please do not share it with anyone.
										</p>
									</td>
								</tr>
							</table>
						</td>
					</tr>
					<!--Seperator-->
					<tr>
						<td style="width: 100%; margin: 0 auto; padding: 0 50px;">
							<span style="display:block; margin:0 auto; background: #d9d9d9; height: 1px; width: 75%;"></span>
						</td>
					</tr>

					<tr>
						<td style="width: 100%; padding: 30px 50px; text-align: center;">
							<p>If you did not initiate this MFA Device reset, your current MFA Device is still safe.</p>
						</td>
					</tr>

					 <!--Template Footer Start -->
            <tr>
                <td style="width: 100%; padding: 15px 15px; background-color: #F3F0E5;">
                    <ul style="margin: 0; padding: 0; list-style: none;">
                        <li style="display: inline-block; line-height: 1; padding: 0 15px; border-right: 1px solid #426474;"><a href="javascript:;" style="text-decoration: none; font-size:14px; color: #426474;">Privacy Policy</a></li>
                        <li style="display: inline-block; line-height: 1; padding: 0 15px; border-right: 1px solid #426474;"><a href="javascript:;" style="text-decoration: none; font-size:14px; color: #426474;">Help Center</a></li>
                        <li style="display: inline-block; line-height: 1; padding: 0 15px;"><a href="javascript:;" style="text-decoration: none; font-size:14px; color: #426474;">Terms of service</a></li>
                    </ul>
                </td>
            </tr>    
            <tr>
                <td style="width: 100%; padding: 0; background-color: #005C4D;">
                    <table style="width: 100%; border-collapse: collapse;">
                        <tbody><tr>
                            <td style="width: 60%; text-align: left; padding: 15px;">
                                <table style="width: 100%; margin: 0 auto;">
                                    <tbody><tr>
                                        <td style="width: 100%;">
                                            <p style="font-size: 14px; font-weight: 400; line-height: 24px; color: #fff; margin: 0;"> © copyright 2025 <a href="javascript:;" style="color:#fff; text-decoration: underline;">prospera.com</a> All Rights Reserved</p>
                                        </td>
                                    </tr>
                                </tbody></table>
                            </td>
                            <td style="width: 40%;">
                                
                            </td>
                        </tr>
                    </tbody></table>
                </td>
            </tr>
            <!--Template Footer End -->
				</tbody>
			</table>
		</body>
		</html>
		`,
	};
}

export async function createNewEmailOtpTemplate(otp, expiresAt, timezone) {
	const formattedExpiry = convertUTCToTimezone(expiresAt, timezone);

	const message = `You requested to change your registered email address. Use the OTP: ${otp}. It is valid until ${formattedExpiry}.`;

	return {
		subject: 'Verify Your New Email Address',
		textBody: message,
		htmlBody: `
        <!DOCTYPE html>
        <html>
			<head>
				<style>
					p{
						margin: 0;
						font-size: 14px;
						line-height: 24px;
						font-weight: 400;
						color: #000;
					}
					p + p{
						margin-top: 15px;
					}
				</style>
			</head>
		<body style="background-color: #F6F8FC;">
			<table style="width: 100%; max-width:800px;margin:50px auto 10px;background-color:#FAFAFA;border: 1px solid #ccc; border-collapse: collapse; border-spacing: 0; font-family: 'Roboto', 'Arial',serif;font-size:100%;font-weight:400;line-height:1.4;color:#000;">
				<tbody>
					<!--Template Header Start -->
					<tr>
						<td style="width: 100%; border-bottom: 1px solid #ccc; background-color: #005C4D; padding: 15px 0;">
							<table style="width: 100%; border-collapse: collapse;">
								<tr>
									<td style="width: 100%; text-align:center;">
										<a href="javascript:;" style="display: inline-block;"><img src="https://prosphera-assets.s3.us-east-1.amazonaws.com/email-template/prospera-logo-white.png" style="width:180px; height:auto;"></a>
									</td>
								</tr>
							</table>
						</td>
					</tr>
					<!--Template Header End -->
					
					<tr>
						<td style="width: 100%; padding: 30px 50px; text-align: center;">
							<p style="font-size: 32px; font-weight: bold; line-height: 1.4; color: #005C4D; margin: 0;">
								Verify Your New Email Address
							</p>
							<p>Use the following <b>OTP</b> to verify your new email address:</p>
						</td>
					</tr>
					<tr>
						<td style="width: 100%; text-align:center; padding: 10px 50px;">
							<img src="https://prosphera-assets.s3.us-east-1.amazonaws.com/email-template/otp-media.png" style="max-width: 450px; height: auto;">
						</td>
					</tr>

					<tr>
						<td style="width: 100%; text-align:center; padding: 10px 50px; padding-top: 30px;">
							<table style="width: 350px; border-collapse: collapse; margin: 0 auto;">
								<tr>
									<td style="background-color: #fff; padding: 10px 40px; border: 1px solid #D9D9D9;">
										<div style="font-size: 36px; font-weight: bold; color:#000; text-align: center;">
											${otp}
										</div>
									</td>    
								</tr>
							</table>
						</td>
					</tr>

					<tr>
						<td style="width: 100%; padding: 20px 50px; text-align: center;">
							<table style="width: 100%; border-collapse: collapse; text-align: center; margin: 0 auto;">
								<tr>
									<td style="width: 100%;">
										<p>
											This <b>OTP</b> is valid until <b>${formattedExpiry}</b>. <br/> Please do not share it with anyone.
										</p>
									</td>
								</tr>
							</table>
						</td>
					</tr>
					<!--Seperator-->
					<tr>
						<td style="width: 100%; margin: 0 auto; padding: 0 50px;">
							<span style="display:block; margin:0 auto; background: #d9d9d9; height: 1px; width: 75%;"></span>
						</td>
					</tr>

					<tr>
						<td style="width: 100%; padding: 30px 50px; text-align: center;">
							<p>If you did not request an email change, please ignore this message.</p>
						</td>
					</tr>

					 <!--Template Footer Start -->
            <tr>
                <td style="width: 100%; padding: 15px 15px; background-color: #F3F0E5;">
                    <ul style="margin: 0; padding: 0; list-style: none;">
                        <li style="display: inline-block; line-height: 1; padding: 0 15px; border-right: 1px solid #426474;"><a href="javascript:;" style="text-decoration: none; font-size:14px; color: #426474;">Privacy Policy</a></li>
                        <li style="display: inline-block; line-height: 1; padding: 0 15px; border-right: 1px solid #426474;"><a href="javascript:;" style="text-decoration: none; font-size:14px; color: #426474;">Help Center</a></li>
                        <li style="display: inline-block; line-height: 1; padding: 0 15px;"><a href="javascript:;" style="text-decoration: none; font-size:14px; color: #426474;">Terms of service</a></li>
                    </ul>
                </td>
            </tr>    
            <tr>
                <td style="width: 100%; padding: 0; background-color: #005C4D;">
                    <table style="width: 100%; border-collapse: collapse;">
                        <tbody><tr>
                            <td style="width: 60%; text-align: left; padding: 15px;">
                                <table style="width: 100%; margin: 0 auto;">
                                    <tbody><tr>
                                        <td style="width: 100%;">
                                            <p style="font-size: 14px; font-weight: 400; line-height: 24px; color: #fff; margin: 0;"> © copyright 2025 <a href="javascript:;" style="color:#fff; text-decoration: underline;">prospera.com</a> All Rights Reserved</p>
                                        </td>
                                    </tr>
                                </tbody></table>
                            </td>
                            <td style="width: 40%;">
                                
                            </td>
                        </tr>
                    </tbody></table>
                </td>
            </tr>
            <!--Template Footer End -->
				</tbody>
			</table>
		</body>
		</html>
        `,
	};
}

export async function createEmailChangeNotificationTemplate(oldEmail, newEmail) {
	const subject = 'Your Prospera Email Address Has Been Changed';
	const textBody = `Your Prospera account email was changed from ${oldEmail} to ${newEmail}. If this wasn't you, contact support immediately.`;
	const htmlBody = `
    <!DOCTYPE html>
    <html>
        <head>
            <meta charset="UTF-8" />
            <title>Email Change Notification</title>
        </head>
        <body style="font-family: Arial, sans-serif; background-color: #f9f9f9; padding: 20px;">
            <div style="max-width: 600px; margin: auto; background: #fff; border-radius: 8px; padding: 30px; box-shadow: 0 2px 4px rgba(0,0,0,0.1);">
                <h2 style="color: #c0392b;">Email Address Changed</h2>
                <p style="font-size: 16px; color: #333;">
                    Your Prospera account email has been changed.
                </p>
                <p style="font-size: 16px; color: #333;">
                    Previous Email: <strong>${oldEmail}</strong><br/>
                    New Email: <strong>${newEmail}</strong>
                </p>
                <p style="font-size: 14px; color: #555;">
                    If this change was not made by you, please contact our support team immediately to secure your account.
                </p>
                <hr style="margin: 30px 0;" />
                <p style="font-size: 14px; margin-top: 30px;">Best regards,<br /><strong>The Prospera Team</strong></p>
            </div>
        </body>
    </html>
    `;

	return { subject, textBody, htmlBody };
}

export async function createCryptoWithdrawalOtpTemplate(otp, expiresAt, timezone) {
	const formattedExpiry = convertUTCToTimezone(expiresAt, timezone);

	const message = `You requested a crypto withdrawal. Use the OTP: ${otp}. It is valid until ${formattedExpiry}.`;

	return {
		subject: 'Verify Your Crypto Withdrawal',
		textBody: message,
		htmlBody: `
		<!DOCTYPE html>
        <html>
			<head>
				<style>
					p{
						margin: 0;
						font-size: 14px;
						line-height: 24px;
						font-weight: 400;
						color: #000;
					}
					p + p{
						margin-top: 15px;
					}
				</style>
			</head>
		<body style="background-color: #F6F8FC;">
			<table style="width: 100%; max-width:800px;margin:50px auto 10px;background-color:#FAFAFA;border: 1px solid #ccc; border-collapse: collapse; border-spacing: 0; font-family: 'Roboto', 'Arial',serif;font-size:100%;font-weight:400;line-height:1.4;color:#000;">
				<tbody>
					<!--Template Header Start -->
					<tr>
						<td style="width: 100%; border-bottom: 1px solid #ccc; background-color: #005C4D; padding: 15px 0;">
							<table style="width: 100%; border-collapse: collapse;">
								<tr>
									<td style="width: 100%; text-align:center;">
										<a href="javascript:;" style="display: inline-block;"><img src="https://prosphera-assets.s3.us-east-1.amazonaws.com/email-template/prospera-logo-white.png" style="width:180px; height:auto;"></a>
									</td>
								</tr>
							</table>
						</td>
					</tr>
					<!--Template Header End -->
					
					<tr>
						<td style="width: 100%; padding: 30px 50px; text-align: center;">
							<p style="font-size: 32px; font-weight: bold; line-height: 1.4; color: #005C4D; margin: 0;">
								Verify Your Crypto Withdrawal
							</p>
							<p>Use the following <b>OTP</b> to confirm your withdrawal:</p>
						</td>
					</tr>
					<tr>
						<td style="width: 100%; text-align:center; padding: 10px 50px;">
							<img src="https://prosphera-assets.s3.us-east-1.amazonaws.com/email-template/otp-media.png" style="max-width: 450px; height: auto;">
						</td>
					</tr>

					<tr>
						<td style="width: 100%; text-align:center; padding: 10px 50px; padding-top: 30px;">
							<table style="width: 350px; border-collapse: collapse; margin: 0 auto;">
								<tr>
									<td style="background-color: #fff; padding: 10px 40px; border: 1px solid #D9D9D9;">
										<div style="font-size: 36px; font-weight: bold; color:#000; text-align: center;">
											${otp}
										</div>
									</td>    
								</tr>
							</table>
						</td>
					</tr>

					<tr>
						<td style="width: 100%; padding: 20px 50px; text-align: center;">
							<table style="width: 100%; border-collapse: collapse; text-align: center; margin: 0 auto;">
								<tr>
									<td style="width: 100%;">
										<p>
											This <b>OTP</b> is valid until <b>${formattedExpiry}</b>. <br/> Please do not share it with anyone.
										</p>
									</td>
								</tr>
							</table>
						</td>
					</tr>
					<!--Seperator-->
					<tr>
						<td style="width: 100%; margin: 0 auto; padding: 0 50px;">
							<span style="display:block; margin:0 auto; background: #d9d9d9; height: 1px; width: 75%;"></span>
						</td>
					</tr>

					<tr>
						<td style="width: 100%; padding: 30px 50px; text-align: center;">
							<p>If you did not request this withdrawal, please ignore this message or contact support immediately.</p>
						</td>
					</tr>

					 <!--Template Footer Start -->
            <tr>
                <td style="width: 100%; padding: 15px 15px; background-color: #F3F0E5;">
                    <ul style="margin: 0; padding: 0; list-style: none;">
                        <li style="display: inline-block; line-height: 1; padding: 0 15px; border-right: 1px solid #426474;"><a href="javascript:;" style="text-decoration: none; font-size:14px; color: #426474;">Privacy Policy</a></li>
                        <li style="display: inline-block; line-height: 1; padding: 0 15px; border-right: 1px solid #426474;"><a href="javascript:;" style="text-decoration: none; font-size:14px; color: #426474;">Help Center</a></li>
                        <li style="display: inline-block; line-height: 1; padding: 0 15px;"><a href="javascript:;" style="text-decoration: none; font-size:14px; color: #426474;">Terms of service</a></li>
                    </ul>
                </td>
            </tr>    
            <tr>
                <td style="width: 100%; padding: 0; background-color: #005C4D;">
                    <table style="width: 100%; border-collapse: collapse;">
                        <tbody><tr>
                            <td style="width: 60%; text-align: left; padding: 15px;">
                                <table style="width: 100%; margin: 0 auto;">
                                    <tbody><tr>
                                        <td style="width: 100%;">
                                            <p style="font-size: 14px; font-weight: 400; line-height: 24px; color: #fff; margin: 0;"> © copyright 2025 <a href="javascript:;" style="color:#fff; text-decoration: underline;">prospera.com</a> All Rights Reserved</p>
                                        </td>
                                    </tr>
                                </tbody></table>
                            </td>
                            <td style="width: 40%;">
                                
                            </td>
                        </tr>
                    </tbody></table>
                </td>
            </tr>
            <!--Template Footer End -->
				</tbody>
			</table>
		</body>
		</html>
        `,

        
	};
}

export async function createFiatWithdrawalOtpTemplate(otp, expiresAt, timezone) {
	const formattedExpiry = convertUTCToTimezone(expiresAt, timezone);

	const message = `You requested a fiat withdrawal. Use the OTP: ${otp}. It is valid until ${formattedExpiry}.`;

	return {
		subject: 'Verify Your Fiat Withdrawal',
		textBody: message,
		htmlBody: `
		<!DOCTYPE html>
        <html>
			<head>
				<style>
					p{
						margin: 0;
						font-size: 14px;
						line-height: 24px;
						font-weight: 400;
						color: #000;
					}
					p + p{
						margin-top: 15px;
					}
				</style>
			</head>
		<body style="background-color: #F6F8FC;">
			<table style="width: 100%; max-width:800px;margin:50px auto 10px;background-color:#FAFAFA;border: 1px solid #ccc; border-collapse: collapse; border-spacing: 0; font-family: 'Roboto', 'Arial',serif;font-size:100%;font-weight:400;line-height:1.4;color:#000;">
				<tbody>
					<!--Template Header Start -->
					<tr>
						<td style="width: 100%; border-bottom: 1px solid #ccc; background-color: #005C4D; padding: 15px 0;">
							<table style="width: 100%; border-collapse: collapse;">
								<tr>
									<td style="width: 100%; text-align:center;">
										<a href="javascript:;" style="display: inline-block;"><img src="https://prosphera-assets.s3.us-east-1.amazonaws.com/email-template/prospera-logo-white.png" style="width:180px; height:auto;"></a>
									</td>
								</tr>
							</table>
						</td>
					</tr>
					<!--Template Header End -->
					
					<tr>
						<td style="width: 100%; padding: 30px 50px; text-align: center;">
							<p style="font-size: 32px; font-weight: bold; line-height: 1.4; color: #005C4D; margin: 0;">
								Verify Your Fiat Withdrawal
							</p>
							<p>Use the following <b>OTP</b> to confirm your withdrawal:</p>
						</td>
					</tr>
					<tr>
						<td style="width: 100%; text-align:center; padding: 10px 50px;">
							<img src="https://prosphera-assets.s3.us-east-1.amazonaws.com/email-template/otp-media.png" style="max-width: 450px; height: auto;">
						</td>
					</tr>

					<tr>
						<td style="width: 100%; text-align:center; padding: 10px 50px; padding-top: 30px;">
							<table style="width: 350px; border-collapse: collapse; margin: 0 auto;">
								<tr>
									<td style="background-color: #fff; padding: 10px 40px; border: 1px solid #D9D9D9;">
										<div style="font-size: 36px; font-weight: bold; color:#000; text-align: center;">
											${otp}
										</div>
									</td>    
								</tr>
							</table>
						</td>
					</tr>

					<tr>
						<td style="width: 100%; padding: 20px 50px; text-align: center;">
							<table style="width: 100%; border-collapse: collapse; text-align: center; margin: 0 auto;">
								<tr>
									<td style="width: 100%;">
										<p>
											This <b>OTP</b> is valid until <b>${formattedExpiry}</b>. <br/> Please do not share it with anyone.
										</p>
									</td>
								</tr>
							</table>
						</td>
					</tr>
					<!--Seperator-->
					<tr>
						<td style="width: 100%; margin: 0 auto; padding: 0 50px;">
							<span style="display:block; margin:0 auto; background: #d9d9d9; height: 1px; width: 75%;"></span>
						</td>
					</tr>

					<tr>
						<td style="width: 100%; padding: 30px 50px; text-align: center;">
							<p>If you did not request this withdrawal, please ignore this message or contact support immediately.</p>
						</td>
					</tr>

					 <!--Template Footer Start -->
            <tr>
                <td style="width: 100%; padding: 15px 15px; background-color: #F3F0E5;">
                    <ul style="margin: 0; padding: 0; list-style: none;">
                        <li style="display: inline-block; line-height: 1; padding: 0 15px; border-right: 1px solid #426474;"><a href="javascript:;" style="text-decoration: none; font-size:14px; color: #426474;">Privacy Policy</a></li>
                        <li style="display: inline-block; line-height: 1; padding: 0 15px; border-right: 1px solid #426474;"><a href="javascript:;" style="text-decoration: none; font-size:14px; color: #426474;">Help Center</a></li>
                        <li style="display: inline-block; line-height: 1; padding: 0 15px;"><a href="javascript:;" style="text-decoration: none; font-size:14px; color: #426474;">Terms of service</a></li>
                    </ul>
                </td>
            </tr>    
            <tr>
                <td style="width: 100%; padding: 0; background-color: #005C4D;">
                    <table style="width: 100%; border-collapse: collapse;">
                        <tbody><tr>
                            <td style="width: 60%; text-align: left; padding: 15px;">
                                <table style="width: 100%; margin: 0 auto;">
                                    <tbody><tr>
                                        <td style="width: 100%;">
                                            <p style="font-size: 14px; font-weight: 400; line-height: 24px; color: #fff; margin: 0;"> © copyright 2025 <a href="javascript:;" style="color:#fff; text-decoration: underline;">prospera.com</a> All Rights Reserved</p>
                                        </td>
                                    </tr>
                                </tbody></table>
                            </td>
                            <td style="width: 40%;">
                                
                            </td>
                        </tr>
                    </tbody></table>
                </td>
            </tr>
            <!--Template Footer End -->
				</tbody>
			</table>
		</body>
		</html>
        `,
	};
}

export async function createPurchaseNotificationTemplate(userEmail, purchaseDetails) {
	const { amountToken, totalCost, paymentMethod, transactionId, date } = purchaseDetails;

	const subject = `You’ve Purchased ${amountToken} PUSD Token`;

	const textBody = `Hello,

You have successfully purchased ${amountToken} PUSD token(s) using ${paymentMethod}. 

Transaction ID: ${transactionId}
Total Cost: ${totalCost} USD
Date: ${date}

If you did not make this transaction, please contact our support immediately.

Thank you for using Prospera!`;

	const htmlBody = `
    <!DOCTYPE html>
    <html>
    <head>
        <meta charset="UTF-8" />
        <title>Purchase Confirmation</title>
    </head>
    <body style="font-family: Arial, sans-serif; background-color: #f9f9f9; padding: 20px;">
        <div style="max-width: 600px; margin: auto; background: #fff; border-radius: 8px; padding: 30px; box-shadow: 0 2px 4px rgba(0,0,0,0.1);">
            <h2 style="color: #27ae60;">Purchase Confirmation</h2>
            <p style="font-size: 16px; color: #333;">
                Hello <strong>${userEmail}</strong>,
            </p>
            <p style="font-size: 16px; color: #333;">
                You have successfully purchased <strong>${amountToken}</strong> PUSD token(s) using <strong>${paymentMethod}</strong>.
            </p>
            <p style="font-size: 16px; color: #333;">
                Transaction ID: <strong>${transactionId}</strong><br/>
                Total Cost: <strong>${totalCost} USD</strong><br/>
                Date: <strong>${date}</strong>
            </p>
            <p style="font-size: 14px; color: #555;">
                If you did not make this transaction, please contact our support immediately to secure your account.
            </p>
            <hr style="margin: 30px 0;" />
            <p style="font-size: 14px; margin-top: 30px;">Best regards,<br /><strong>The Prospera Team</strong></p>
        </div>
    </body>
    </html>
    `;

	return { subject, textBody, htmlBody };
}

export async function createFiatPurchaseNotificationTemplate(userEmail, purchaseDetails) {
	const { amountToken, totalCost, paymentMethod, referenceId, date } = purchaseDetails;

	const subject = `You’ve Purchased ${amountToken} PUSD Token`;

	const textBody = `Hello,

You have successfully purchased ${amountToken} PUSD token(s) using ${paymentMethod}. 

Reference ID: ${referenceId}
Total Cost: ${totalCost} USD
Date: ${date}

If you did not make this transaction, please contact our support immediately.

Thank you for using Prospera!`;

	const htmlBody = `
    <!DOCTYPE html>
    <html>
    <head>
        <meta charset="UTF-8" />
        <title>Purchase Confirmation</title>
    </head>
    <body style="font-family: Arial, sans-serif; background-color: #f9f9f9; padding: 20px;">
        <div style="max-width: 600px; margin: auto; background: #fff; border-radius: 8px; padding: 30px; box-shadow: 0 2px 4px rgba(0,0,0,0.1);">
            <h2 style="color: #27ae60;">Purchase Confirmation</h2>
            <p style="font-size: 16px; color: #333;">
                Hello <strong>${userEmail}</strong>,
            </p>
            <p style="font-size: 16px; color: #333;">
                You have successfully purchased <strong>${amountToken}</strong> PUSD token(s) using <strong>${paymentMethod}</strong>.
            </p>
            <p style="font-size: 16px; color: #333;">
                Reference ID: <strong>${referenceId}</strong><br/>
                Total Cost: <strong>${totalCost} USD</strong><br/>
                Date: <strong>${date}</strong>
            </p>
            <p style="font-size: 14px; color: #555;">
                If you did not make this transaction, please contact our support immediately to secure your account.
            </p>
            <hr style="margin: 30px 0;" />
            <p style="font-size: 14px; margin-top: 30px;">Best regards,<br /><strong>The Prospera Team</strong></p>
        </div>
    </body>
    </html>
    `;

	return { subject, textBody, htmlBody };
}

export async function createEarlyWithdrawalTemplate(otp, expiresAt, timezone) {
	const formattedExpiry = convertUTCToTimezone(expiresAt, timezone);

	const message = `You requested to proceed with an early withdrawal. Use the OTP: ${otp}. It is valid until ${formattedExpiry}.`;

	return {
		subject: 'Verify Your Early Withdrawal',
		textBody: message,
		htmlBody: `
        <!DOCTYPE html>
        <html>
			<head>
				<style>
					p{
						margin: 0;
						font-size: 14px;
						line-height: 24px;
						font-weight: 400;
						color: #000;
					}
					p + p{
						margin-top: 15px;
					}
				</style>
			</head>
		<body style="background-color: #F6F8FC;">
			<table style="width: 100%; max-width:800px;margin:50px auto 10px;background-color:#FAFAFA;border: 1px solid #ccc; border-collapse: collapse; border-spacing: 0; font-family: 'Roboto', 'Arial',serif;font-size:100%;font-weight:400;line-height:1.4;color:#000;">
				<tbody>
					<!--Template Header Start -->
					<tr>
						<td style="width: 100%; border-bottom: 1px solid #ccc; background-color: #005C4D; padding: 15px 0;">
							<table style="width: 100%; border-collapse: collapse;">
								<tr>
									<td style="width: 100%; text-align:center;">
										<a href="javascript:;" style="display: inline-block;"><img src="https://prosphera-assets.s3.us-east-1.amazonaws.com/email-template/prospera-logo-white.png" style="width:180px; height:auto;"></a>
									</td>
								</tr>
							</table>
						</td>
					</tr>
					<!--Template Header End -->
					
					<tr>
						<td style="width: 100%; padding: 30px 50px; text-align: center;">
							<p style="font-size: 32px; font-weight: bold; line-height: 1.4; color: #005C4D; margin: 0;">
								Verify Your Early Withdrawal
							</p>
							<p>Use the following <b>OTP</b> to confirm your early withdrawal request:</p>
						</td>
					</tr>
					<tr>
						<td style="width: 100%; text-align:center; padding: 10px 50px;">
							<img src="https://prosphera-assets.s3.us-east-1.amazonaws.com/email-template/otp-media.png" style="max-width: 450px; height: auto;">
						</td>
					</tr>

					<tr>
						<td style="width: 100%; text-align:center; padding: 10px 50px; padding-top: 30px;">
							<table style="width: 350px; border-collapse: collapse; margin: 0 auto;">
								<tr>
									<td style="background-color: #fff; padding: 10px 40px; border: 1px solid #D9D9D9;">
										<div style="font-size: 36px; font-weight: bold; color:#000; text-align: center;">
											${otp}
										</div>
									</td>    
								</tr>
							</table>
						</td>
					</tr>

					<tr>
						<td style="width: 100%; padding: 20px 50px; text-align: center;">
							<table style="width: 100%; border-collapse: collapse; text-align: center; margin: 0 auto;">
								<tr>
									<td style="width: 100%;">
										<p>
											This <b>OTP</b> is valid until <b>${formattedExpiry}</b>. <br/> Please do not share it with anyone.
										</p>
									</td>
								</tr>
							</table>
						</td>
					</tr>
					<!--Seperator-->
					<tr>
						<td style="width: 100%; margin: 0 auto; padding: 0 50px;">
							<span style="display:block; margin:0 auto; background: #d9d9d9; height: 1px; width: 75%;"></span>
						</td>
					</tr>

					<tr>
						<td style="width: 100%; padding: 30px 50px; text-align: center;">
							<p>If you did not request this early withdrawal, please ignore this message or contact support immediately.</p>
						</td>
					</tr>

					 <!--Template Footer Start -->
            <tr>
                <td style="width: 100%; padding: 15px 15px; background-color: #F3F0E5;">
                    <ul style="margin: 0; padding: 0; list-style: none;">
                        <li style="display: inline-block; line-height: 1; padding: 0 15px; border-right: 1px solid #426474;"><a href="javascript:;" style="text-decoration: none; font-size:14px; color: #426474;">Privacy Policy</a></li>
                        <li style="display: inline-block; line-height: 1; padding: 0 15px; border-right: 1px solid #426474;"><a href="javascript:;" style="text-decoration: none; font-size:14px; color: #426474;">Help Center</a></li>
                        <li style="display: inline-block; line-height: 1; padding: 0 15px;"><a href="javascript:;" style="text-decoration: none; font-size:14px; color: #426474;">Terms of service</a></li>
                    </ul>
                </td>
            </tr>    
            <tr>
                <td style="width: 100%; padding: 0; background-color: #005C4D;">
                    <table style="width: 100%; border-collapse: collapse;">
                        <tbody><tr>
                            <td style="width: 60%; text-align: left; padding: 15px;">
                                <table style="width: 100%; margin: 0 auto;">
                                    <tbody><tr>
                                        <td style="width: 100%;">
                                            <p style="font-size: 14px; font-weight: 400; line-height: 24px; color: #fff; margin: 0;"> © copyright 2025 <a href="javascript:;" style="color:#fff; text-decoration: underline;">prospera.com</a> All Rights Reserved</p>
                                        </td>
                                    </tr>
                                </tbody></table>
                            </td>
                            <td style="width: 40%;">
                                
                            </td>
                        </tr>
                    </tbody></table>
                </td>
            </tr>
            <!--Template Footer End -->
				</tbody>
			</table>
		</body>
		</html>
        `,
	};
}

export async function createZohoContactCreatedTemplate(name, contactDetails) {
	const {
		id,
		email,
		phone,
	} = contactDetails;

	const subject = `Your Zoho Contact Has Been Created`;

	const textBody = `Hello ${name},

Your contact has been successfully created in our support system.

Contact ID: ${id}
Email: ${email}
Phone: ${phone || "N/A"}

If you need further assistance, simply reply to this email.

Thank you,
The Prospera Team
`;

	const htmlBody = `
    <!DOCTYPE html>
    <html>
    <head>
        <meta charset="UTF-8" />
        <title>Zoho Contact Created</title>
    </head>
    <body style="font-family: Arial, sans-serif; background-color: #f9f9f9; padding: 20px;">
        <div style="max-width: 600px; margin: auto; background: #fff; border-radius: 8px; padding: 30px; box-shadow: 0 2px 4px rgba(0,0,0,0.1);">
            <h2 style="color: #2c3e50;">Zoho Contact Created</h2>
            <p style="font-size: 16px; color: #333;">
                Hello <strong>${name}</strong>,
            </p>
            <p style="font-size: 16px; color: #333;">
                Your contact has been successfully created in our support system.
            </p>
            <p style="font-size: 16px; color: #333;">
                <strong>Contact ID:</strong> ${id}<br/>
                <strong>Email:</strong> ${email}<br/>
                <strong>Phone:</strong> ${phone || "N/A"}<br/>
            </p>
            <p style="font-size: 14px; color: #555;">
                If you need further assistance, simply reply to this email and our team will be happy to help.
            </p>
            <hr style="margin: 30px 0;" />
            <p style="font-size: 14px; margin-top: 30px;">Best regards,<br /><strong>The Prospera Team</strong></p>
        </div>
    </body>
    </html>
    `;

	// TODO: actually send via your email service here
	return { subject, textBody, htmlBody };
}

export async function createWelcomeEmailTemplate(name) {
	const subject = `Welcome to Prospera`;

	const textBody = `Dear ${name},

You’ve successfully registered with Prospera. Your secure digital wallet is now ready.

Access your dashboard and start exploring.

Best Regards,
Prospera Team
`;

	const htmlBody = `
  <!DOCTYPE html>
  <html>
  <head>
      <style>
          p {
              margin: 0;
              font-size: 14px;
              line-height: 24px;
              font-weight: 400;
              color: #333333;
          }
          p + p {
              margin-top: 15px;
          }
      </style>
  </head>
  <body style="background-color: #F6F8FC;">
      <table style="width: 100%; max-width:800px;margin:50px auto 10px;background-color:#FAFAFA;border: 1px solid #ccc; border-collapse: collapse; border-spacing: 0; font-family: 'Roboto', 'Arial',serif;font-size:100%;font-weight:400;line-height:1.4;color:#000;">
          <tbody>
              <!-- Header -->
              <tr>
                  <td style="width: 100%; border-bottom: 1px solid #ccc; background-color: #005C4D; padding: 15px 0;">
                      <table style="width: 100%; border-collapse: collapse;">
                          <tbody>
                              <tr>
                                  <td style="width: 100%; text-align:center;">
                                      <a href="https://prospera.com" style="display: inline-block;">
                                          <img src="https://prosphera-assets.s3.us-east-1.amazonaws.com/email-template/prospera-logo-white.png" style="width:180px; height:auto;" alt="Prospera Logo">
                                      </a>
                                  </td>
                              </tr>
                          </tbody>
                      </table>
                  </td>
              </tr>
              
              <!-- Title -->
              <tr>
                  <td style="width: 100%; padding: 30px 50px; text-align: center;">
                      <p style="font-size: 32px; font-weight: bold; line-height: 1.4; color: #005C4D; margin: 0;">
                          Registration Complete: <br> Welcome to Prospera
                      </p>
                  </td>
              </tr>

              <!-- Image -->
              <tr>
                  <td style="width: 100%; text-align:center; padding: 10px 50px;">
                      <img src="https://prosphera-assets.s3.us-east-1.amazonaws.com/email-template/register-complete-media.png" style="max-width: 450px; height: auto;" alt="Registration Complete">
                  </td>
              </tr>

              <!-- Content -->
              <tr>
                  <td style="width: 100%; padding: 20px 150px;">
                      <table style="width: 100%; border-collapse: collapse; text-align: center; margin: 0 auto;">
                          <tbody>
                              <tr>
                                  <td style="width: 100%;">
                                      <p style="font-size: 22px; font-weight: 400; line-height: 30px; color: #000;">
                                          Dear <b>${name},</b>
                                      </p>
                                      <p>
                                          You’ve successfully registered with Prospera. Your secure digital wallet is now ready.
                                      </p>
                                      <div style="max-width:420px; margin: 20px auto; padding: 20px 0; background: #fff; border: 1px solid #D9D9D9; border-radius: 12px;">
                                          <p style="margin-bottom: 10px;">Access your dashboard here</p>
                                          <a target="_blank" href="https://prospera.com/login" style="display: inline-block; text-decoration:none; text-align: center; padding: 12px 30px; background: #005C4D; border-radius: 8px; font-size: 14px; font-weight: 400; color: #fff; text-transform: capitalize; letter-spacing: 0.5px;">Log in</a>
                                      </div>
                                      <p>
                                          Need help or have questions? Contact support anytime.
                                      </p>
                                  </td>
                              </tr>
                          </tbody>
                      </table>
                  </td>
              </tr>

              <!-- Signature -->
              <tr>
                  <td style="width: 100%; padding: 30px 50px; text-align:center;">
                      <p style="font-size:16px; font-weight: 400;">Best Regards</p>
                      <p style="margin: 0; font-size:16px; color:#005C4D; font-weight: bold;">Prospera Team</p>
                  </td>
              </tr>

              <!-- Footer -->
              <tr>
                  <td style="width: 100%; padding: 15px 15px; background-color: #F3F0E5;">
                      <ul style="margin: 0; padding: 0; list-style: none; text-align: center;">
                          <li style="display: inline-block; line-height: 1; padding: 0 15px; border-right: 1px solid #426474;">
                              <a href="https://prospera.com/privacy-policy" style="text-decoration: none; font-size:14px; color: #426474;">Privacy Policy</a>
                          </li>
                          <li style="display: inline-block; line-height: 1; padding: 0 15px; border-right: 1px solid #426474;">
                              <a href="https://prospera.com/help-center" style="text-decoration: none; font-size:14px; color: #426474;">Help Center</a>
                          </li>
                          <li style="display: inline-block; line-height: 1; padding: 0 15px;">
                              <a href="https://prospera.com/terms" style="text-decoration: none; font-size:14px; color: #426474;">Terms of Service</a>
                          </li>
                      </ul>
                  </td>
              </tr>
              <tr>
                  <td style="width: 100%; padding: 0; background-color: #005C4D;">
                      <table style="width: 100%; border-collapse: collapse;">
                          <tbody>
                              <tr>
                                  <td style="width: 60%; text-align: left; padding: 15px;">
                                      <p style="font-size: 14px; font-weight: 400; line-height: 24px; color: #fff; margin: 0;">
                                          © copyright 2025 
                                          <a href="https://prospera.com" style="color:#fff; text-decoration: underline;">prospera.com</a> 
                                          All Rights Reserved
                                      </p>
                                  </td>
                                  <td style="width: 40%;"></td>
                              </tr>
                          </tbody>
                      </table>
                  </td>
              </tr>
          </tbody>
      </table>
  </body>
  </html>
  `;

	return { subject, textBody, htmlBody };
}
