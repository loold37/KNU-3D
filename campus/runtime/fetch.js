// Reads a file, with a few more tries when the way to it was disturbed: no
// connection, a busy server, a transfer that broke off. A file that is not there
// is not asked for again. Whatever goes wrong, the message names the file.
export async function load(url, read, { tries = 4, wait = 600 } = {}) {
  for (let n = 1; ; n++) try {
    const response = await fetch(url)
    if (!response.ok) throw Object.assign(new Error(`HTTP ${response.status}`), { final: response.status < 500 && ![408, 425, 429].includes(response.status) })
    return await read(response)
  } catch (error) {
    if (n === tries || error.final) throw new Error(`${url}: ${error.message}`)
    await new Promise(done => setTimeout(done, wait * 3 ** (n - 1)))
  }
}
