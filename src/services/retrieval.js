/**
 * Wikipedia retrieval service for Retrieval-Augmented Generation (RAG).
 */

/**
 * Searches Wikipedia for a given topic and returns a text summary extract.
 * Performs a search to get the most relevant page title, then retrieves
 * the page summary.
 * 
 * @param {string} topic - The topic to search for.
 * @returns {Promise<string|null>} A text summary of the topic, or null if retrieval fails.
 */
export async function retrieveWikipediaContext(topic) {
  if (!topic || topic.trim() === '') {
    return null;
  }

  try {
    // Step 1: Search Wikipedia for the best matching page title
    const searchUrl = `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(topic)}&utf8=1&format=json&origin=*`;
    const searchResponse = await fetch(searchUrl);
    
    if (!searchResponse.ok) {
      console.warn(`Wikipedia search failed with status: ${searchResponse.status}`);
      return null;
    }

    const searchData = await searchResponse.json();
    const results = searchData?.query?.search;
    
    if (!results || results.length === 0) {
      console.log(`No Wikipedia pages found matching topic: "${topic}"`);
      return null;
    }

    // Get the title of the top search result
    const bestMatchTitle = results[0].title;
    console.log(`Wikipedia best match for "${topic}": "${bestMatchTitle}"`);

    // Step 2: Retrieve the page summary extract using the REST API
    const summaryUrl = `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(bestMatchTitle)}`;
    const summaryResponse = await fetch(summaryUrl);
    
    if (!summaryResponse.ok) {
      console.warn(`Wikipedia summary fetch failed with status: ${summaryResponse.status}`);
      // Fallback: Use the HTML-stripped snippet from the search results
      const snippet = results[0].snippet || '';
      const cleanSnippet = snippet.replace(/<\/?[^>]+(>|$)/g, ""); // Strip HTML tags
      return cleanSnippet ? `Wikipedia context summary: ${cleanSnippet}` : null;
    }

    const summaryData = await summaryResponse.json();
    return summaryData.extract || null;

  } catch (error) {
    console.error('Error retrieving context from Wikipedia:', error);
    return null;
  }
}
