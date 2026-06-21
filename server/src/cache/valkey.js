import valkey from 'valkey';

export async function initValkey() {
  const client = valkey.createClient({
    url: process.env.VALKEY_URL || 'redis://localhost:6379'
  });

  client.on('error', (err) => {
    console.error('Valkey client error:', err);
  });

  await client.connect();
  return client;
}
