# Follow a book number through the code

[Türkçe](isbn.tr.md) · [DartAtlas tour](first-tour.md) · [DartAtlas manual](../README.md)

You just joined the bookshop team. A tester asks a question.

> Someone pasted a book number with spaces at both ends. We trim the number before searching the catalog. Do we also trim it before saving it to the reading list?

Use the screenshots below or follow along in the map. Try answering each question before opening the answer.

## 1. Find the book screen

[Download the bookshop map](https://github.com/E-MRE/dartatlas/raw/refs/heads/main/docs/bookshop.html). If GitHub displays source code, use **Download raw file** on the [file page](bookshop.html). Open the downloaded HTML file in a modern browser. No installation is required. The example sends no network requests.

Choose **Data journey → Guide → BookPage**. Leave the search box empty.

![BookPage lists rawIsbn and isbn separately under shop.dart.](pick-en.png)

`rawIsbn` holds the original book number. The code uses the name `isbn` later. Select **rawIsbn** to start with the original value.

## 2. Read the path to the catalog

With **Where to?** selected, choose `GET /books/v1/{isbn}` under **Server requests**. On a small screen, use **All results** to return to the destinations.

![The request path shows rawIsbn, trim and isbn in order.](request-en.png)

The green box summarizes the result. Follow the line below it from top to bottom. The `trim` operation removes spaces from both ends, so `" 123 "` becomes `"123"`. The map infers this operation from the [sample code](../example/lib/shop.dart#L38). It never reads a real customer's book number.

**Make a prediction.** Does this path alone tell you what goes into the reading list?

<details>
<summary>Check your answer</summary>

No. You have only traced the catalog request. The reading list could receive its number from somewhere else. Keep the same starting point and change the destination.

</details>

## 3. Compare the reading list

Under **Writes and display**, choose **add** with `ReadingList.save()` underneath. Look for an operation that appears on both paths.

<details>
<summary>Reveal the shared operation and the evidence</summary>

![The path to the reading list also passes through trim.](write-en.png)

Both paths pass through `trim`. The book screen [cleans the number once](../example/lib/shop.dart#L21-L24). The next method [passes the same value to the catalog and the reading list](../example/lib/shop.dart#L9-L14). You can see where the list [adds the value](../example/lib/catalog.dart#L23).

You can now tell the tester, “On the book screen I checked, both operations use the trimmed number. I would test a number with surrounding spaces in both the search and the saved list to confirm the behavior.”

</details>

Choose **Play path** to follow the steps on the map. **Back to data journey** keeps your selection. When reviewing with a developer, open **Code steps** for the files and line numbers.

## 4. Try it yourself

The team wants to rename the `book_isbn` field. Would that also change the `{isbn}` part of the catalog URL? Select **book_isbn** under **Data fields · JSON** and compare the last step with the request path.

<details>
<summary>Reveal the answer and the two files</summary>

In this example, [BookQuery.toJson](../example/lib/shop.dart#L44) sets the field name and [BookEndpoints.details](../example/lib/catalog.dart#L4) builds the URL. Changing only the field name leaves the URL unchanged. Two destinations sharing a starting point does not establish that one feeds the other.

</details>

## Where do I start in my project?

[Install DartAtlas](../README.md#install-from-a-local-checkout), run `dartatlas` in your project directory and pick one familiar screen. Maps can contain paths and service addresses. Review private maps before sharing them.

| Question | First move |
|---|---|
| Where does the user's input go? | Choose **Data journey → Where to?** |
| Where did the displayed amount come from? | Choose **Where from?** to work backward. |
| What might a button trigger? | Pick the trigger in **Screens → Screen contents**. |
| What should I test after changing a method? | Select the method and open **Impact analysis**. |
| Where is this class defined? | Search for it in **Architecture**. |

When only one direction has evidence, the guide opens that direction. Dashed lines mark possible links. If a search reaches its limit, start again from an intermediate value. A missing path cannot rule out runtime behavior.
