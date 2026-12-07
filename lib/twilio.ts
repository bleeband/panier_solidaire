type EnvoiSms = {
  destinataire: string;
  message: string;
};

type ReponseTwilio = {
  sid?: string;
  code?: number;
  message?: string;
};

export class ErreurTwilio extends Error {
  constructor(
    message: string,
    public readonly code: string,
  ) {
    super(message);
    this.name = "ErreurTwilio";
  }
}

function configurationTwilio() {
  const accountSid = process.env.TWILIO_ACCOUNT_SID?.trim();
  const apiKey = process.env.TWILIO_API_KEY_SID?.trim() || process.env.TWILIO_API_KEY?.trim();
  const apiSecret = process.env.TWILIO_API_KEY_SECRET?.trim() || process.env.TWILIO_API_SECRET?.trim();
  const messagingServiceSid = process.env.TWILIO_MESSAGING_SERVICE_SID?.trim();

  if (!accountSid || !apiKey || !apiSecret || !messagingServiceSid) {
    throw new ErreurTwilio("Configuration Twilio incomplète.", "CONFIGURATION");
  }

  return { accountSid, apiKey, apiSecret, messagingServiceSid };
}

export function verifierConfigurationTwilio() {
  configurationTwilio();
}

export async function envoyerSmsTwilio({ destinataire, message }: EnvoiSms) {
  const config = configurationTwilio();
  const donnees = new URLSearchParams({
    To: destinataire,
    MessagingServiceSid: config.messagingServiceSid,
    Body: message,
  });
  const authentification = Buffer.from(`${config.apiKey}:${config.apiSecret}`).toString("base64");
  const reponse = await fetch(
    `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(config.accountSid)}/Messages.json`,
    {
      method: "POST",
      headers: {
        Authorization: `Basic ${authentification}`,
        "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8",
      },
      body: donnees,
      cache: "no-store",
    },
  );
  const resultat = await reponse.json().catch(() => null) as ReponseTwilio | null;

  if (!reponse.ok || !resultat?.sid) {
    throw new ErreurTwilio(
      resultat?.message || "Twilio a refusé le message.",
      String(resultat?.code || reponse.status),
    );
  }

  return resultat.sid;
}
