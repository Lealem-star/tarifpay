import {
  checkBalance,
  sendBulkSms,
  sendOtp,
  sendSingleSms,
} from '../services/geezsms.service';

async function main() {
  const [, , command, arg1, arg2, arg3, arg4] = process.argv;

  if (!command || command === '--help' || command === '-h') {
    console.log(`Usage:
  npm run sms:test -- balance
  npm run sms:test -- send <phone> "<message>"
  npm run sms:test -- otp <phone>
  npm run sms:test -- bulk <phone> "<message>" <notify_url> [fname]`);
    process.exit(0);
  }

  switch (command) {
    case 'balance': {
      const result = await checkBalance();
      console.log(JSON.stringify(result, null, 2));
      break;
    }
    case 'send': {
      if (!arg1 || !arg2) {
        throw new Error('Usage: npm run sms:test -- send <phone> "<message>"');
      }
      const result = await sendSingleSms({ phone: arg1, msg: arg2 });
      console.log(JSON.stringify(result, null, 2));
      break;
    }
    case 'otp': {
      if (!arg1) {
        throw new Error('Usage: npm run sms:test -- otp <phone>');
      }
      const result = await sendOtp({ phone: arg1 });
      console.log(JSON.stringify(result, null, 2));
      break;
    }
    case 'bulk': {
      if (!arg1 || !arg2 || !arg3) {
        throw new Error(
          'Usage: npm run sms:test -- bulk <phone> "<message>" <notify_url> [fname]',
        );
      }
      const result = await sendBulkSms({
        contacts: [{ phone_number: arg1, ...(arg4 ? { fname: arg4 } : {}) }],
        msg: arg2,
        notify_url: arg3,
      });
      console.log(JSON.stringify(result, null, 2));
      break;
    }
    default:
      throw new Error(`Unknown command "${command}". Run with --help for usage.`);
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
