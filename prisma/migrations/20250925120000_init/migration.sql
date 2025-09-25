-- CreateEnum
CREATE TYPE "Role" AS ENUM ('USER', 'ADMIN', 'MODERATOR');

-- CreateEnum
CREATE TYPE "UserVerificationStatus" AS ENUM ('UNVERIFIED', 'PENDING', 'KYC_VERIFIED', 'KYB_VERIFIED', 'KYC_AND_KYB_VERIFIED');

-- CreateEnum
CREATE TYPE "UserType" AS ENUM ('INDIVIDUAL', 'BUSINESS');

-- CreateEnum
CREATE TYPE "InvestorType" AS ENUM ('RETAIL_INVESTOR', 'ACCELERATE_INVESTOR');

-- CreateEnum
CREATE TYPE "OtpPurpose" AS ENUM ('LOGIN', 'REGISTER', 'PASSWORD_RESET', 'FORGOT_PASSWORD', 'MFA_UPDATE', 'EMAIL_UPDATE', 'PHONE_UPDATE', 'REGISTER_EMAIL', 'REGISTER_PHONE', 'CRYPTO_WITHDRAWAL', 'FIAT_WITHDRAWAL', 'EARLY_WITHDRAWAL');

-- CreateEnum
CREATE TYPE "RegistrationStep" AS ENUM ('INITIATED', 'OTP_VERIFIED', 'SECURITY_QUESTIONS_VERIFIED', 'MFA_SETUP_COMPLETED', 'ONBOARDING_QUESTIONNAIRE_COMPLETED', 'EMAIL_OTP_VERIFIED', 'PHONE_OTP_VERIFIED');

-- CreateEnum
CREATE TYPE "RiskTolerance" AS ENUM ('LOW', 'MODERATE', 'HIGH');

-- CreateEnum
CREATE TYPE "EmploymentStatus" AS ENUM ('BUSINESS_OWNER', 'SENIOR_EXECUTIVE', 'PROFESSIONAL', 'INVESTOR', 'RETIRED', 'TRUST_BENEFICIARY', 'FAMILY_OFFICE_REPRESENTATIVE', 'OTHER');

-- CreateEnum
CREATE TYPE "AnnualIncome" AS ENUM ('BETWEEN_250K_500K', 'BETWEEN_500K_1M', 'BETWEEN_1M_5M', 'ABOVE_5M');

-- CreateEnum
CREATE TYPE "NetWorth" AS ENUM ('BETWEEN_1M_5M', 'BETWEEN_5M_10M', 'BETWEEN_10M_25M', 'ABOVE_25M');

-- CreateEnum
CREATE TYPE "ExpectedInvestedVolume" AS ENUM ('BETWEEN_100K_250K', 'BETWEEN_250K_500K', 'BETWEEN_500K_1M', 'ABOVE_1M');

-- CreateEnum
CREATE TYPE "SourceOfFunds" AS ENUM ('BUSINESS_INCOME', 'SALE_OF_ASSETS', 'INVESTMENT_RETURNS', 'REAL_ESTATE_SALE', 'INHERITANCE', 'PRIVATE_EQUITY_EXIT', 'CRYPTO_LIQUIDITY_EVENT', 'OTHER');

-- CreateEnum
CREATE TYPE "TransactionType" AS ENUM ('PURCHASE', 'SELL', 'STAKE', 'UNSTAKE', 'FIAT_DEPOSIT', 'FIAT_WITHDRAW', 'CRYPTO_SEND', 'CRYPTO_RECEIVE', 'EXCHANGE', 'BANK_TRANSFER');

-- CreateEnum
CREATE TYPE "TransactionStatus" AS ENUM ('PENDING', 'COMPLETED', 'FAILED');

-- CreateEnum
CREATE TYPE "TransactionSecurityFlag" AS ENUM ('HIGH', 'MEDIUM', 'LOW');

-- CreateEnum
CREATE TYPE "CardType" AS ENUM ('VISA', 'MASTERCARD', 'AMERICAN_EXPRESS', 'DISCOVER', 'JCB', 'DINERS_CLUB', 'UNIONPAY', 'OTHER');

-- CreateEnum
CREATE TYPE "BankAccountType" AS ENUM ('CHECKING', 'SAVINGS', 'BUSINESS_CHECKING', 'BUSINESS_SAVINGS', 'MONEY_MARKET', 'OTHER');

-- CreateEnum
CREATE TYPE "KYCStatus" AS ENUM ('PENDING', 'IN_PROGRESS', 'APPROVED', 'REJECTED', 'EXPIRED');

-- CreateEnum
CREATE TYPE "MicroDepositStatus" AS ENUM ('PENDING', 'SENT', 'VERIFIED', 'FAILED', 'EXPIRED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "CryptoTransactionType" AS ENUM ('DEPOSIT', 'WITHDRAWAL', 'TRANSFER', 'EXCHANGE', 'PURCHASE', 'CONVERT');

-- CreateEnum
CREATE TYPE "CryptoTransactionStatus" AS ENUM ('PENDING', 'COMPLETED', 'FAILED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "VaultStatus" AS ENUM ('ACTIVE', 'INACTIVE', 'PENDING', 'ERROR');

-- CreateEnum
CREATE TYPE "WalletStatus" AS ENUM ('ACTIVE', 'INACTIVE', 'PENDING', 'ERROR');

-- CreateEnum
CREATE TYPE "WithdrawalStatus" AS ENUM ('PENDING_VERIFICATION', 'AWAITING_ADMIN_APPROVAL', 'APPROVED', 'REJECTED', 'COMPLETED', 'FAILED', 'PROCESSING', 'CANCELLED');

-- CreateEnum
CREATE TYPE "WithdrawalRequestType" AS ENUM ('TRANSFER', 'WITHDRAW', 'CONVERT');

-- CreateEnum
CREATE TYPE "FiatTransactionType" AS ENUM ('DEPOSIT', 'WITHDRAWAL', 'PURCHASE', 'REFUND', 'CONVERT');

-- CreateEnum
CREATE TYPE "FiatTransactionStatus" AS ENUM ('PENDING', 'PROCESSING', 'COMPLETED', 'FAILED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "FiatPaymentMethod" AS ENUM ('CARD', 'BANK_TRANSFER', 'UPI', 'WALLET', 'APPLE_PAY');

-- CreateEnum
CREATE TYPE "TokenPurchaseStatus" AS ENUM ('PENDING', 'COMPLETED');

-- CreateEnum
CREATE TYPE "LockUpPeriod" AS ENUM ('THREE_MONTHS', 'SIX_MONTHS', 'TWELVE_MONTHS');

-- CreateEnum
CREATE TYPE "RewardClaimingType" AS ENUM ('MANUAL', 'DIRECTLY_TO_ACCOUNT');

-- CreateEnum
CREATE TYPE "Status" AS ENUM ('ACTIVE', 'COMPLETED', 'CANCELLED', 'WITHDRAW');

-- CreateEnum
CREATE TYPE "CountryStatus" AS ENUM ('ACTIVE', 'INACTIVE');

-- CreateEnum
CREATE TYPE "LimitType" AS ENUM ('WITHDRAW', 'BUY_TOKEN', 'PURCHASE', 'STAKING', 'PLATFORM_FEE');

-- CreateEnum
CREATE TYPE "LogAction" AS ENUM ('CREATE', 'UPDATE', 'DELETE');

-- CreateEnum
CREATE TYPE "PlatformFeeType" AS ENUM ('FIXED', 'PERCENTAGE');

-- CreateEnum
CREATE TYPE "SeonApprovalType" AS ENUM ('AUTO', 'REQUIRED', 'REJECTED');

-- CreateTable
CREATE TABLE "SystemConfig" (
    "id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SystemConfig_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "users" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "password" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "role" "Role" NOT NULL DEFAULT 'USER',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "lastLogin" TIMESTAMP(3),
    "refreshToken" TEXT,
    "refreshTokenExp" TIMESTAMP(3),
    "mfaSecret" TEXT,
    "verficationStatus" "UserVerificationStatus" NOT NULL DEFAULT 'UNVERIFIED',
    "investorType" "InvestorType" NOT NULL DEFAULT 'RETAIL_INVESTOR',
    "userType" "UserType" NOT NULL DEFAULT 'INDIVIDUAL',
    "name" TEXT,
    "phoneNumber" TEXT,
    "preferredCurrencyId" TEXT,
    "prosperaId" TEXT,
    "isFrozen" BOOLEAN NOT NULL DEFAULT false,
    "seonRegisterScore" DECIMAL(5,2),
    "seonResponse" JSONB,
    "zohoAccountId" TEXT,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "user_profiles" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "dob" TIMESTAMP(3),
    "address" TEXT,
    "state" TEXT,
    "zipCode" INTEGER,
    "kycStartedAt" TIMESTAMP(3),
    "sumsubApplicantId" TEXT,
    "country" TEXT,

    CONSTRAINT "user_profiles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "user_security_questions" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "question" TEXT NOT NULL,
    "answer" TEXT NOT NULL,

    CONSTRAINT "user_security_questions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "onboarding_questionnaires" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "proofOfFundBankStatementUrl" TEXT,
    "proofOfFundInvestmentStatementUrl" TEXT,
    "riskTolerance" "RiskTolerance" NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "employmentStatus" "EmploymentStatus" NOT NULL,
    "annualIncome" "AnnualIncome" NOT NULL,
    "netWorth" "NetWorth" NOT NULL,
    "expectedInvestedVolume" "ExpectedInvestedVolume" NOT NULL,
    "sourceOfFunds" "SourceOfFunds" NOT NULL,

    CONSTRAINT "onboarding_questionnaires_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "password_change_request" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "newPassword" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "password_change_request_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UserSession" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "device" TEXT NOT NULL,
    "os" TEXT NOT NULL,
    "browser" TEXT NOT NULL,
    "location" TEXT,
    "ipAddress" TEXT,
    "refreshToken" TEXT NOT NULL,
    "refreshTokenExp" TIMESTAMP(3) NOT NULL,
    "isCurrent" BOOLEAN NOT NULL DEFAULT false,
    "lastActive" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "timeZone" TEXT,

    CONSTRAINT "UserSession_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PendingUserRegistration" (
    "email" TEXT NOT NULL,
    "password" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "phoneNumber" TEXT NOT NULL,
    "dob" TIMESTAMP(3),
    "address" TEXT,
    "state" TEXT,
    "zipCode" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "mfaSecret" TEXT,
    "securityQuestions" JSONB,
    "currentStep" "RegistrationStep" NOT NULL DEFAULT 'INITIATED',
    "investorType" "InvestorType" NOT NULL DEFAULT 'RETAIL_INVESTOR',
    "userType" "UserType" NOT NULL DEFAULT 'INDIVIDUAL',
    "country" TEXT,
    "seonRegisterScore" DECIMAL(5,2),
    "seonResponse" JSONB,
    "zohoAccountId" TEXT,

    CONSTRAINT "PendingUserRegistration_pkey" PRIMARY KEY ("email")
);

-- CreateTable
CREATE TABLE "LoginSession" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "emailVerified" BOOLEAN NOT NULL DEFAULT false,
    "otpVerified" BOOLEAN NOT NULL DEFAULT false,
    "mfaVerified" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LoginSession_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UserOtp" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "phoneNumber" TEXT,
    "code" TEXT NOT NULL,
    "purpose" "OtpPurpose" NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "secret" TEXT,

    CONSTRAINT "UserOtp_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SecurityQuestion" (
    "id" TEXT NOT NULL,
    "question" VARCHAR(255) NOT NULL,
    "maxAnswerLength" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SecurityQuestion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "user_cards" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "cardNumber" TEXT NOT NULL,
    "lastFourDigits" TEXT NOT NULL,
    "cardHolderName" TEXT NOT NULL,
    "expiryMonth" INTEGER NOT NULL,
    "expiryYear" INTEGER NOT NULL,
    "cardType" "CardType" NOT NULL,
    "nickname" TEXT,
    "isDefault" BOOLEAN NOT NULL DEFAULT false,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "isVerified" BOOLEAN NOT NULL DEFAULT false,
    "verifiedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "cvv" TEXT NOT NULL,
    "seonSecurityScore" INTEGER,

    CONSTRAINT "user_cards_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "user_bank_accounts" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "accountType" "BankAccountType" NOT NULL,
    "bankName" TEXT NOT NULL,
    "branchName" TEXT,
    "accountHolderName" TEXT NOT NULL,
    "bankAddress" TEXT,
    "bankCity" TEXT,
    "bankState" TEXT,
    "bankCountry" TEXT NOT NULL DEFAULT 'US',
    "bankZipCode" TEXT,
    "nickname" TEXT,
    "isDefault" BOOLEAN NOT NULL DEFAULT false,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "isVerified" BOOLEAN NOT NULL DEFAULT false,
    "verifiedAt" TIMESTAMP(3),
    "kycStatus" "KYCStatus" NOT NULL DEFAULT 'PENDING',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "accountHash" TEXT,
    "encryptedAccountNumber" TEXT NOT NULL,
    "encryptedIban" TEXT,
    "encryptedSwiftCode" TEXT,
    "hashedRoutingNumber" TEXT NOT NULL,
    "keyVersion" INTEGER NOT NULL DEFAULT 1,
    "microDepositAttempts" INTEGER NOT NULL DEFAULT 0,
    "microDepositExpiresAt" TIMESTAMP(3),
    "microDepositStatus" "MicroDepositStatus" NOT NULL DEFAULT 'PENDING',
    "seonSecurityScore" INTEGER,
    "isNostroAccount" BOOLEAN NOT NULL DEFAULT false,
    "nostroAccountNumber" TEXT,
    "nostroBankAddress" TEXT,
    "nostroBankCountry" TEXT,
    "nostroBankName" TEXT,
    "nostroBankswiftCode" TEXT,
    "nostroBankswiftFee" TEXT,
    "nostroBankAccountNumber" TEXT,

    CONSTRAINT "user_bank_accounts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "micro_deposits" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "amount1" DECIMAL(3,2) NOT NULL,
    "amount2" DECIMAL(3,2) NOT NULL,
    "status" "MicroDepositStatus" NOT NULL DEFAULT 'SENT',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "maxAttempts" INTEGER NOT NULL DEFAULT 3,
    "sentAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "verifiedAt" TIMESTAMP(3),

    CONSTRAINT "micro_deposits_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "supported_tokens" (
    "id" TEXT NOT NULL,
    "symbol" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "logoUrl" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "code" TEXT NOT NULL,
    "isDeleted" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "supported_tokens_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "supported_networks" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "fireblocksAssetSuffix" TEXT NOT NULL,
    "logoUrl" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "isDeleted" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "supported_networks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "token_networks" (
    "id" TEXT NOT NULL,
    "tokenId" TEXT NOT NULL,
    "networkId" TEXT NOT NULL,
    "fireblocksAssetId" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "token_networks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "supported_currencies" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "symbol" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "logoUrl" TEXT,
    "isDeleted" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "supported_currencies_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "token_prices" (
    "id" TEXT NOT NULL,
    "price" DECIMAL(18,8) NOT NULL,
    "timestamp" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "tokenId" TEXT NOT NULL,
    "quoteCurrencyId" TEXT NOT NULL,

    CONSTRAINT "token_prices_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "currency_prices" (
    "id" TEXT NOT NULL,
    "currencyId" TEXT NOT NULL,
    "price" DECIMAL(18,8) NOT NULL,
    "timestamp" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "referenceCurrencyId" TEXT NOT NULL,

    CONSTRAINT "currency_prices_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "token_holdings" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "liquid_tokens" DECIMAL(18,8) NOT NULL DEFAULT 0,
    "staked_tokens" DECIMAL(18,8) NOT NULL DEFAULT 0,
    "last_updated" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "token_holdings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UserVault" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "fireblocksId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "autoFuel" BOOLEAN NOT NULL DEFAULT true,
    "hiddenOnUI" BOOLEAN NOT NULL DEFAULT false,
    "status" "VaultStatus" NOT NULL DEFAULT 'ACTIVE',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "UserVault_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "wallet" (
    "id" TEXT NOT NULL,
    "address" TEXT NOT NULL,
    "amount" DECIMAL(18,8) NOT NULL DEFAULT 0,
    "status" "WalletStatus" NOT NULL DEFAULT 'ACTIVE',
    "token_network_id" TEXT NOT NULL,
    "userVaultId" TEXT NOT NULL,

    CONSTRAINT "wallet_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "crypto_holdings" (
    "id" TEXT NOT NULL,
    "wallet_id" TEXT NOT NULL,
    "token_id" TEXT NOT NULL,
    "amount" DECIMAL(18,8) NOT NULL DEFAULT 0,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "crypto_holdings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "user_fiat_vaults" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "user_fiat_vaults_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "fiat_holdings" (
    "id" TEXT NOT NULL,
    "currency_id" TEXT NOT NULL,
    "amount" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "applePayHoldings" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "banktransferHoldings" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "cardHoldings" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "vault_id" TEXT NOT NULL,

    CONSTRAINT "fiat_holdings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DepositAddress" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "token_id" TEXT NOT NULL,
    "network_id" TEXT NOT NULL,
    "assetId" TEXT NOT NULL,
    "address" TEXT NOT NULL,
    "tag" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DepositAddress_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "crypto_transactions" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "vaultId" TEXT NOT NULL,
    "token_network_id" TEXT NOT NULL,
    "type" "CryptoTransactionType" NOT NULL,
    "status" "CryptoTransactionStatus" NOT NULL,
    "amount" DECIMAL(36,18) NOT NULL,
    "fee" DECIMAL(36,18),
    "fireblocksTransactionId" TEXT,
    "txHash" TEXT,
    "sourceAddress" TEXT,
    "destinationAddress" TEXT,
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "sessionId" TEXT,
    "fromAmount" DECIMAL(36,18),

    CONSTRAINT "crypto_transactions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CryptoWithdrawalRequest" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "amount" DECIMAL(36,18) NOT NULL,
    "token_network_id" TEXT,
    "destination" TEXT NOT NULL,
    "emailVerified" BOOLEAN NOT NULL DEFAULT false,
    "mfaVerified" BOOLEAN NOT NULL DEFAULT false,
    "status" "WithdrawalStatus" NOT NULL DEFAULT 'PENDING_VERIFICATION',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "requestType" "WithdrawalRequestType" NOT NULL DEFAULT 'WITHDRAW',
    "transactionId" TEXT,

    CONSTRAINT "CryptoWithdrawalRequest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "fiat_withdrawal_requests" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "amount" DECIMAL(18,2) NOT NULL,
    "currencyId" TEXT NOT NULL,
    "destinationAccountId" TEXT,
    "destinationCardId" TEXT,
    "transactionId" TEXT,
    "status" "WithdrawalStatus" NOT NULL DEFAULT 'PENDING_VERIFICATION',
    "emailVerified" BOOLEAN NOT NULL DEFAULT false,
    "mfaVerified" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "fiat_withdrawal_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "fiat_transactions" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "type" "FiatTransactionType" NOT NULL,
    "status" "FiatTransactionStatus" NOT NULL,
    "amount" DECIMAL(18,2) NOT NULL,
    "currencyId" TEXT NOT NULL,
    "paymentMethod" "FiatPaymentMethod" NOT NULL,
    "referenceId" TEXT,
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "vaultId" TEXT NOT NULL,
    "sessionId" TEXT,
    "fromAmount" DECIMAL(36,18),

    CONSTRAINT "fiat_transactions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "token_purchases" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "tokenNetworkId" TEXT NOT NULL,
    "amountToken" DECIMAL(36,18) NOT NULL,
    "tokenPrice" DECIMAL(18,6) NOT NULL,
    "totalCost" DECIMAL(18,2) NOT NULL,
    "fiatTransactionId" TEXT,
    "cryptoTransactionId" TEXT,
    "status" "TokenPurchaseStatus" NOT NULL DEFAULT 'PENDING',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "customerRefId" TEXT,
    "depositAddress" TEXT,

    CONSTRAINT "token_purchases_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "staking" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "assetName" TEXT NOT NULL,
    "lockUpPeriod" "LockUpPeriod" NOT NULL,
    "amountToStake" DECIMAL(10,3) NOT NULL,
    "rewardClaiming" "RewardClaimingType" NOT NULL,
    "stakeStartDate" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "stakeEndDate" TIMESTAMP(3) NOT NULL,
    "redemptionDate" TIMESTAMP(3),
    "interestPeriod" TEXT,
    "estAPY" DECIMAL(10,3) NOT NULL,
    "estimatedInterests" DECIMAL(10,3) NOT NULL,
    "status" "Status" NOT NULL DEFAULT 'ACTIVE',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "currentValue" DECIMAL(10,3) NOT NULL,
    "stakeId" TEXT NOT NULL,
    "accruedInterest" DECIMAL(10,3) NOT NULL DEFAULT 0,
    "currentProgress" DECIMAL(5,2) NOT NULL DEFAULT 0,

    CONSTRAINT "staking_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Country" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "code" TEXT,
    "status" "CountryStatus" NOT NULL DEFAULT 'ACTIVE',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Country_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "State" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "status" "CountryStatus" NOT NULL DEFAULT 'ACTIVE',
    "countryId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "State_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "City" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "status" "CountryStatus" NOT NULL DEFAULT 'ACTIVE',
    "stateId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "City_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "NotificationSetting" (
    "userId" TEXT NOT NULL,
    "email" TEXT NOT NULL DEFAULT 'on',
    "phone" TEXT NOT NULL DEFAULT 'on',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "push" TEXT NOT NULL DEFAULT 'on',
    "marketPrice" TEXT NOT NULL DEFAULT 'on',
    "portfolioSummary" TEXT NOT NULL DEFAULT 'on',
    "receiveInvestment" TEXT NOT NULL DEFAULT 'on',
    "receiveSecurity" TEXT NOT NULL DEFAULT 'on',
    "receiveTransaction" TEXT NOT NULL DEFAULT 'on',

    CONSTRAINT "NotificationSetting_pkey" PRIMARY KEY ("userId")
);

-- CreateTable
CREATE TABLE "EarlyWithdrawalSession" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "stakeId" TEXT NOT NULL,
    "emailVerified" BOOLEAN NOT NULL DEFAULT false,
    "mfaVerified" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EarlyWithdrawalSession_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AdminActionLog" (
    "id" TEXT NOT NULL,
    "adminId" TEXT NOT NULL,
    "actionType" TEXT NOT NULL,
    "targetId" TEXT,
    "description" TEXT,
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AdminActionLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LimitConfig" (
    "id" TEXT NOT NULL,
    "type" "LimitType" NOT NULL,
    "limitAmount" DOUBLE PRECISION,
    "timeWindowHrs" INTEGER,
    "platformFeeType" "PlatformFeeType",
    "platformFeeValue" DOUBLE PRECISION,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LimitConfig_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LimitLog" (
    "id" TEXT NOT NULL,
    "adminId" TEXT NOT NULL,
    "action" "LogAction" NOT NULL,
    "type" "LimitType" NOT NULL,
    "oldValue" JSONB,
    "newValue" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LimitLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SeonApprovalRule" (
    "id" TEXT NOT NULL,
    "approvalType" "SeonApprovalType" NOT NULL,
    "minScore" INTEGER NOT NULL,
    "maxScore" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SeonApprovalRule_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StakingConfig" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "apr" DOUBLE PRECISION NOT NULL,
    "earlywithdrawAllowed" BOOLEAN NOT NULL DEFAULT true,
    "minAmount" DOUBLE PRECISION NOT NULL,
    "maxAmount" DOUBLE PRECISION NOT NULL,
    "lockPeriod" INTEGER NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "isDeleted" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StakingConfig_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UserActionLog" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "reason" TEXT,
    "timestamp" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "UserActionLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "logs" (
    "id" TEXT NOT NULL,
    "tableName" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "recordId" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "oldData" JSONB,
    "newData" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "_TokenNetworks" (
    "A" TEXT NOT NULL,
    "B" TEXT NOT NULL,

    CONSTRAINT "_TokenNetworks_AB_pkey" PRIMARY KEY ("A","B")
);

-- CreateIndex
CREATE UNIQUE INDEX "SystemConfig_key_key" ON "SystemConfig"("key");

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE UNIQUE INDEX "users_prosperaId_key" ON "users"("prosperaId");

-- CreateIndex
CREATE INDEX "users_email_idx" ON "users"("email");

-- CreateIndex
CREATE UNIQUE INDEX "user_profiles_userId_key" ON "user_profiles"("userId");

-- CreateIndex
CREATE INDEX "user_security_questions_userId_idx" ON "user_security_questions"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "onboarding_questionnaires_userId_key" ON "onboarding_questionnaires"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "password_change_request_userId_key" ON "password_change_request"("userId");

-- CreateIndex
CREATE INDEX "password_change_request_userId_idx" ON "password_change_request"("userId");

-- CreateIndex
CREATE INDEX "UserSession_userId_idx" ON "UserSession"("userId");

-- CreateIndex
CREATE INDEX "UserSession_refreshToken_idx" ON "UserSession"("refreshToken");

-- CreateIndex
CREATE INDEX "LoginSession_email_idx" ON "LoginSession"("email");

-- CreateIndex
CREATE INDEX "UserOtp_email_phoneNumber_purpose_idx" ON "UserOtp"("email", "phoneNumber", "purpose");

-- CreateIndex
CREATE UNIQUE INDEX "UserOtp_email_phoneNumber_purpose_key" ON "UserOtp"("email", "phoneNumber", "purpose");

-- CreateIndex
CREATE INDEX "user_cards_userId_idx" ON "user_cards"("userId");

-- CreateIndex
CREATE INDEX "user_cards_userId_isDefault_idx" ON "user_cards"("userId", "isDefault");

-- CreateIndex
CREATE INDEX "user_cards_userId_isActive_idx" ON "user_cards"("userId", "isActive");

-- CreateIndex
CREATE UNIQUE INDEX "user_bank_accounts_accountHash_key" ON "user_bank_accounts"("accountHash");

-- CreateIndex
CREATE INDEX "user_bank_accounts_userId_idx" ON "user_bank_accounts"("userId");

-- CreateIndex
CREATE INDEX "user_bank_accounts_userId_isDefault_idx" ON "user_bank_accounts"("userId", "isDefault");

-- CreateIndex
CREATE INDEX "user_bank_accounts_userId_isActive_idx" ON "user_bank_accounts"("userId", "isActive");

-- CreateIndex
CREATE INDEX "user_bank_accounts_hashedRoutingNumber_idx" ON "user_bank_accounts"("hashedRoutingNumber");

-- CreateIndex
CREATE INDEX "user_bank_accounts_accountHash_idx" ON "user_bank_accounts"("accountHash");

-- CreateIndex
CREATE INDEX "user_bank_accounts_keyVersion_idx" ON "user_bank_accounts"("keyVersion");

-- CreateIndex
CREATE INDEX "micro_deposits_accountId_idx" ON "micro_deposits"("accountId");

-- CreateIndex
CREATE INDEX "micro_deposits_status_idx" ON "micro_deposits"("status");

-- CreateIndex
CREATE INDEX "micro_deposits_expiresAt_idx" ON "micro_deposits"("expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "supported_tokens_code_key" ON "supported_tokens"("code");

-- CreateIndex
CREATE UNIQUE INDEX "supported_networks_code_key" ON "supported_networks"("code");

-- CreateIndex
CREATE UNIQUE INDEX "token_networks_tokenId_networkId_key" ON "token_networks"("tokenId", "networkId");

-- CreateIndex
CREATE UNIQUE INDEX "supported_currencies_code_key" ON "supported_currencies"("code");

-- CreateIndex
CREATE INDEX "token_prices_tokenId_quoteCurrencyId_timestamp_idx" ON "token_prices"("tokenId", "quoteCurrencyId", "timestamp");

-- CreateIndex
CREATE UNIQUE INDEX "token_prices_tokenId_quoteCurrencyId_key" ON "token_prices"("tokenId", "quoteCurrencyId");

-- CreateIndex
CREATE UNIQUE INDEX "currency_prices_currencyId_referenceCurrencyId_key" ON "currency_prices"("currencyId", "referenceCurrencyId");

-- CreateIndex
CREATE UNIQUE INDEX "token_holdings_user_id_key" ON "token_holdings"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "UserVault_userId_key" ON "UserVault"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "UserVault_fireblocksId_key" ON "UserVault"("fireblocksId");

-- CreateIndex
CREATE UNIQUE INDEX "wallet_userVaultId_token_network_id_key" ON "wallet"("userVaultId", "token_network_id");

-- CreateIndex
CREATE UNIQUE INDEX "crypto_holdings_wallet_id_token_id_key" ON "crypto_holdings"("wallet_id", "token_id");

-- CreateIndex
CREATE UNIQUE INDEX "user_fiat_vaults_userId_key" ON "user_fiat_vaults"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "fiat_holdings_vault_id_currency_id_key" ON "fiat_holdings"("vault_id", "currency_id");

-- CreateIndex
CREATE UNIQUE INDEX "DepositAddress_address_key" ON "DepositAddress"("address");

-- CreateIndex
CREATE UNIQUE INDEX "DepositAddress_userId_token_id_network_id_key" ON "DepositAddress"("userId", "token_id", "network_id");

-- CreateIndex
CREATE INDEX "crypto_transactions_userId_idx" ON "crypto_transactions"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "CryptoWithdrawalRequest_transactionId_key" ON "CryptoWithdrawalRequest"("transactionId");

-- CreateIndex
CREATE INDEX "fiat_transactions_userId_idx" ON "fiat_transactions"("userId");

-- CreateIndex
CREATE INDEX "token_purchases_userId_idx" ON "token_purchases"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "staking_stakeId_key" ON "staking"("stakeId");

-- CreateIndex
CREATE INDEX "staking_userId_idx" ON "staking"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "Country_name_key" ON "Country"("name");

-- CreateIndex
CREATE UNIQUE INDEX "EarlyWithdrawalSession_userId_stakeId_key" ON "EarlyWithdrawalSession"("userId", "stakeId");

-- CreateIndex
CREATE UNIQUE INDEX "LimitConfig_type_key" ON "LimitConfig"("type");

-- CreateIndex
CREATE INDEX "_TokenNetworks_B_index" ON "_TokenNetworks"("B");

-- AddForeignKey
ALTER TABLE "users" ADD CONSTRAINT "users_preferredCurrencyId_fkey" FOREIGN KEY ("preferredCurrencyId") REFERENCES "supported_currencies"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_profiles" ADD CONSTRAINT "user_profiles_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_security_questions" ADD CONSTRAINT "user_security_questions_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "onboarding_questionnaires" ADD CONSTRAINT "onboarding_questionnaires_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserSession" ADD CONSTRAINT "UserSession_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_cards" ADD CONSTRAINT "user_cards_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_bank_accounts" ADD CONSTRAINT "user_bank_accounts_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "micro_deposits" ADD CONSTRAINT "micro_deposits_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "user_bank_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "micro_deposits" ADD CONSTRAINT "micro_deposits_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "token_networks" ADD CONSTRAINT "token_networks_networkId_fkey" FOREIGN KEY ("networkId") REFERENCES "supported_networks"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "token_networks" ADD CONSTRAINT "token_networks_tokenId_fkey" FOREIGN KEY ("tokenId") REFERENCES "supported_tokens"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "token_prices" ADD CONSTRAINT "token_prices_quoteCurrencyId_fkey" FOREIGN KEY ("quoteCurrencyId") REFERENCES "supported_currencies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "token_prices" ADD CONSTRAINT "token_prices_tokenId_fkey" FOREIGN KEY ("tokenId") REFERENCES "supported_tokens"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "currency_prices" ADD CONSTRAINT "currency_prices_currencyId_fkey" FOREIGN KEY ("currencyId") REFERENCES "supported_currencies"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "currency_prices" ADD CONSTRAINT "currency_prices_referenceCurrencyId_fkey" FOREIGN KEY ("referenceCurrencyId") REFERENCES "supported_currencies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "token_holdings" ADD CONSTRAINT "token_holdings_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserVault" ADD CONSTRAINT "UserVault_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "wallet" ADD CONSTRAINT "wallet_token_network_id_fkey" FOREIGN KEY ("token_network_id") REFERENCES "token_networks"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "wallet" ADD CONSTRAINT "wallet_userVaultId_fkey" FOREIGN KEY ("userVaultId") REFERENCES "UserVault"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "crypto_holdings" ADD CONSTRAINT "crypto_holdings_token_id_fkey" FOREIGN KEY ("token_id") REFERENCES "supported_tokens"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_fiat_vaults" ADD CONSTRAINT "user_fiat_vaults_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fiat_holdings" ADD CONSTRAINT "fiat_holdings_currency_id_fkey" FOREIGN KEY ("currency_id") REFERENCES "supported_currencies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fiat_holdings" ADD CONSTRAINT "fiat_holdings_vault_id_fkey" FOREIGN KEY ("vault_id") REFERENCES "user_fiat_vaults"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DepositAddress" ADD CONSTRAINT "DepositAddress_network_id_fkey" FOREIGN KEY ("network_id") REFERENCES "supported_networks"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DepositAddress" ADD CONSTRAINT "DepositAddress_token_id_fkey" FOREIGN KEY ("token_id") REFERENCES "supported_tokens"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DepositAddress" ADD CONSTRAINT "DepositAddress_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "crypto_transactions" ADD CONSTRAINT "crypto_transactions_token_network_id_fkey" FOREIGN KEY ("token_network_id") REFERENCES "token_networks"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "crypto_transactions" ADD CONSTRAINT "crypto_transactions_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "crypto_transactions" ADD CONSTRAINT "crypto_transactions_vaultId_fkey" FOREIGN KEY ("vaultId") REFERENCES "UserVault"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CryptoWithdrawalRequest" ADD CONSTRAINT "CryptoWithdrawalRequest_transactionId_fkey" FOREIGN KEY ("transactionId") REFERENCES "crypto_transactions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CryptoWithdrawalRequest" ADD CONSTRAINT "CryptoWithdrawalRequest_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fiat_withdrawal_requests" ADD CONSTRAINT "fiat_withdrawal_requests_currencyId_fkey" FOREIGN KEY ("currencyId") REFERENCES "supported_currencies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fiat_withdrawal_requests" ADD CONSTRAINT "fiat_withdrawal_requests_destinationAccountId_fkey" FOREIGN KEY ("destinationAccountId") REFERENCES "user_bank_accounts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fiat_withdrawal_requests" ADD CONSTRAINT "fiat_withdrawal_requests_destinationCardId_fkey" FOREIGN KEY ("destinationCardId") REFERENCES "user_cards"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fiat_withdrawal_requests" ADD CONSTRAINT "fiat_withdrawal_requests_transactionId_fkey" FOREIGN KEY ("transactionId") REFERENCES "fiat_transactions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fiat_withdrawal_requests" ADD CONSTRAINT "fiat_withdrawal_requests_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fiat_transactions" ADD CONSTRAINT "fiat_transactions_currencyId_fkey" FOREIGN KEY ("currencyId") REFERENCES "supported_currencies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fiat_transactions" ADD CONSTRAINT "fiat_transactions_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fiat_transactions" ADD CONSTRAINT "fiat_transactions_vaultId_fkey" FOREIGN KEY ("vaultId") REFERENCES "user_fiat_vaults"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "token_purchases" ADD CONSTRAINT "token_purchases_cryptoTransactionId_fkey" FOREIGN KEY ("cryptoTransactionId") REFERENCES "crypto_transactions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "token_purchases" ADD CONSTRAINT "token_purchases_fiatTransactionId_fkey" FOREIGN KEY ("fiatTransactionId") REFERENCES "fiat_transactions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "token_purchases" ADD CONSTRAINT "token_purchases_tokenNetworkId_fkey" FOREIGN KEY ("tokenNetworkId") REFERENCES "token_networks"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "token_purchases" ADD CONSTRAINT "token_purchases_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "staking" ADD CONSTRAINT "staking_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "State" ADD CONSTRAINT "State_countryId_fkey" FOREIGN KEY ("countryId") REFERENCES "Country"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "City" ADD CONSTRAINT "City_stateId_fkey" FOREIGN KEY ("stateId") REFERENCES "State"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NotificationSetting" ADD CONSTRAINT "NotificationSetting_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EarlyWithdrawalSession" ADD CONSTRAINT "EarlyWithdrawalSession_stakeId_fkey" FOREIGN KEY ("stakeId") REFERENCES "staking"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EarlyWithdrawalSession" ADD CONSTRAINT "EarlyWithdrawalSession_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AdminActionLog" ADD CONSTRAINT "AdminActionLog_adminId_fkey" FOREIGN KEY ("adminId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LimitLog" ADD CONSTRAINT "LimitLog_adminId_fkey" FOREIGN KEY ("adminId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserActionLog" ADD CONSTRAINT "UserActionLog_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_TokenNetworks" ADD CONSTRAINT "_TokenNetworks_A_fkey" FOREIGN KEY ("A") REFERENCES "supported_networks"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_TokenNetworks" ADD CONSTRAINT "_TokenNetworks_B_fkey" FOREIGN KEY ("B") REFERENCES "supported_tokens"("id") ON DELETE CASCADE ON UPDATE CASCADE;

