# Akoma Ntoso (LegalDocML) format for INCEpTION

A [custom XML format](https://github.com/inception-project/inception/blob/main/inception/inception-io-xml/src/main/resources/META-INF/asciidoc/user-guide/formats-xml-custom.adoc)
for annotating [OASIS LegalDocML / Akoma Ntoso](https://www.oasis-open.org/committees/legaldocml/)
documents in INCEpTION.

⚠️ NOTE: This format works best with INCEpTION 41.0 or higher. 

It lets you import AKN XML (acts, bills, amendments, judgments, debates, …) and
annotate it in INCEpTION's built-in Apache Annotator editor, with section
structure, sentence splitting, and styled rendering driven by the AKN element
vocabulary. It is namespace-aware and works with both the OASIS-ratified
namespace (`…/ns/akn/3.0`) and the pre-OASIS `CSD03` namespace used by Italian
Senate documents.

![An Akoma Ntoso act open in INCEpTION's Apache Annotator editor, showing the section outline and span annotations](screenshot.png)

Like the [custom format examples](https://github.com/inception-project/inception-xml-formats-examples),
this definition offers practical but limited support for the full AKN
specification. In particular, AKN XML can only be imported. Export of AKN XML with embedded annotations is not supported. Export of the annotated texts is only possible e.g. via UIMA CAS JSON or UIMA CAS XMI. More comprehensive support would require a companion custom editor or
native support in INCEpTION. Consider this repository as a basis for discussion of how a future more inclusive native support within INCEpTION might look like. 

## Installation

INCEpTION discovers custom XML formats by scanning each subdirectory of
`<inception-home>/xml-formats/` for a `plugin.json`. To install this format,
clone it into a subdirectory there:

```
git clone https://github.com/inception-project/inception-legaldocml-format.git \
  "<inception-home>/xml-formats/legaldocml"
```

The subdirectory name becomes part of the format ID —
`custom-xml-format-legaldocml` for the example above — and the Apache Annotator
editor auto-routes to it.

Restart INCEpTION. "Akoma Ntoso (LegalDocML)" then appears as an import format
when you create or configure a project.

## What's in this repository

| File | Purpose |
| --- | --- |
| `plugin.json` | Declares the format name, its stylesheet/script, and which AKN elements are treated as sections vs. blocks; enables sentence splitting within block elements. |
| `policy.yaml` | XML sanitization policy. Allows AKN content by default and prunes the `<meta>` and `<proprietary>` blocks so metadata is not rendered into the document body. |
| `styles.css` | Namespace-aware rendering CSS for the AKN vocabulary. |
| `aknDocumentStructure.js` | Document-structure factory used by the editor to derive the section outline. |
