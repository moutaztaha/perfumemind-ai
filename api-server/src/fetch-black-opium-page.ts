async function main() {
  console.log('Fetching Black Opium page from Fragrantica...');
  try {
    const response = await fetch('https://www.fragrantica.com/perfume/Yves-Saint-Laurent/Black-Opium-27814.html', {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
      },
    });
    if (!response.ok) {
      console.error(`Failed: status ${response.status}`);
      return;
    }
    const html = await response.text();
    // Search for fimgs.net/mdimg/perfume or similar in the page
    const matches = html.match(/https?:\/\/[^\s"']+\.net\/[^\s"']+\d+\.jpg/g);
    console.log('Found image matches:');
    console.log(matches ? [...new Set(matches)].slice(0, 10) : 'None');
  } catch (e) {
    console.error(e);
  }
}

main();
