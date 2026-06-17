/*
 * Licensed to the Technische Universität Darmstadt under one
 * or more contributor license agreements.  See the NOTICE file
 * distributed with this work for additional information
 * regarding copyright ownership.  The Technische Universität Darmstadt
 * licenses this file to you under the Apache License, Version 2.0 (the
 * "License"); you may not use this file except in compliance
 * with the License.
 *
 * http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

/*
 * AKN-specific DocumentStructureStrategy for INCEpTION. Plain ES module-free
 * JS so the editor can load it via a <script> tag and pull the factory off
 * globalThis (the same convention HtmlDocumentStructure uses).
 *
 * The DOM this strategy sees has already gone through the editor's
 * normalizeSectionsForPinning step: every AKN section element (those listed
 * in plugin.json's "sectionElements") is wrapped in an XHTML <sec-wrap> whose
 * data-section-type attribute holds the original local name (e.g.
 * "section", "paragraph", "crossheading"). The strategy walks the wrappers,
 * not the AKN elements directly.
 *
 * The strategy enforces two AKN-specific TOC rules:
 *
 *   1. A subdivision with only a <num> and no <heading>/<shortTitle>/etc.
 *      contributes no TOC entry. The generic generateTOC() drops nodes whose
 *      extractTitle() returns undefined, so returning undefined is sufficient.
 *
 *   2. A <crossheading>/<hcontainer name="crossheading"> that sits as a
 *      sibling before a real section is a presentational group label, not a
 *      structural container. Its text is folded into the title of the
 *      following section, and the cross-heading itself is suppressed from the
 *      TOC. The fold happens via DOM annotation in preprocess() (writing a
 *      data-akn-crossheading attribute on the next wrapper); extractTitle()
 *      then prepends that text to the section's own title.
 */
(function (global) {
    'use strict';

    var AKN_NS_PREFIX = 'http://docs.oasis-open.org/legaldocml/ns/akn/';
    var XHTML_NS = 'http://www.w3.org/1999/xhtml';

    // Element types that carry the displayable section name. <num> is the
    // enumerator (e.g. "142"); it must only contribute when there is also a
    // real title element. <shortTitle>, <longTitle>, <docTitle> are AKN's
    // canonical title elements; <heading> is the inline title used inside
    // numbered subdivisions like <section>; <name> is used by some AKN
    // documents for parties / actors and is harmless as a fallback.
    var HEADING_LOCAL_NAMES = ['heading', 'shortTitle', 'longTitle', 'docTitle', 'name'];

    function isAknElement(el) {
        // AKN elements either still live in the AKN namespace or are the
        // wrapped child of a <sec-wrap> (whose namespaceURI is XHTML but
        // whose data-section-type names the AKN element).
        return el && typeof el.namespaceURI === 'string'
            && el.namespaceURI.indexOf(AKN_NS_PREFIX) === 0;
    }

    function aknChildByLocalName(parent, localName) {
        if (!parent) return null;
        var c = parent.firstElementChild;
        while (c) {
            if (c.localName === localName && isAknElement(c)) return c;
            c = c.nextElementSibling;
        }
        return null;
    }

    function findHeadingChild(wrapped) {
        for (var i = 0; i < HEADING_LOCAL_NAMES.length; i++) {
            var h = aknChildByLocalName(wrapped, HEADING_LOCAL_NAMES[i]);
            if (h) return h;
        }
        return null;
    }

    function textOf(el) {
        if (!el) return '';
        var t = el.textContent;
        return t ? t.replace(/\s+/g, ' ').trim() : '';
    }

    function isCrossheading(wrapped) {
        if (!wrapped) return false;
        if (wrapped.localName === 'crossheading') return true;
        // AKN also expresses cross-headings via <hcontainer name="crossheading">.
        return wrapped.localName === 'hcontainer'
            && wrapped.getAttribute && wrapped.getAttribute('name') === 'crossheading';
    }

    function wrappedElementOf(secWrap) {
        // <sec-wrap> wraps exactly one element (the original AKN node). It is
        // always the first element child; the wrapper has no other structural
        // children.
        return secWrap.firstElementChild;
    }

    function AknDocumentStructure() {
        this.sectionSelector = 'sec-wrap';
    }

    AknDocumentStructure.prototype.preprocess = function (container) {
        if (!container) return;
        // Fold cross-headings into the title of the following section: walk
        // every sec-wrap, detect those that wrap a cross-heading, and copy
        // their text onto the next sec-wrap sibling so extractTitle() can
        // surface the combined label. We never mutate the AKN elements
        // themselves -- only data-akn-* attributes on sec-wrap -- so
        // character offsets are unchanged.
        var wraps = container.querySelectorAll('sec-wrap');
        for (var i = 0; i < wraps.length; i++) {
            var wrap = wraps[i];
            var wrapped = wrappedElementOf(wrap);
            if (!wrapped || !isCrossheading(wrapped)) continue;

            var text = textOf(wrapped);
            if (!text) continue;

            // Annotate the next sibling sec-wrap (the section the cross-heading
            // is logically labelling). Skip if it is itself a cross-heading or
            // does not exist.
            var sibling = wrap.nextElementSibling;
            while (sibling && sibling.localName !== 'sec-wrap') {
                sibling = sibling.nextElementSibling;
            }
            if (!sibling) continue;
            var siblingWrapped = wrappedElementOf(sibling);
            if (siblingWrapped && isCrossheading(siblingWrapped)) continue;

            sibling.setAttribute('data-akn-crossheading', text);
            // Mark the cross-heading wrapper so extractTitle() can suppress it.
            wrap.setAttribute('data-akn-suppress-toc', 'true');
        }
    };

    AknDocumentStructure.prototype.extractTitle = function (section) {
        if (section.getAttribute('data-akn-suppress-toc') === 'true') {
            return undefined;
        }
        var wrapped = wrappedElementOf(section);
        if (!wrapped) return undefined;

        // Rule 1: bare enumerator (<num> only, no heading element) => no TOC
        // entry. The wrapper that holds e.g. <paragraph><num>(1)</num>...</paragraph>
        // would otherwise contribute a "(1)" line.
        var heading = findHeadingChild(wrapped);
        if (!heading) return undefined;

        var headingText = textOf(heading);
        if (!headingText) return undefined;

        // Compose with the enumerator when present so e.g. <section> renders
        // as "142 Information notices" rather than just "Information notices".
        var num = aknChildByLocalName(wrapped, 'num');
        var numText = textOf(num);
        var base = numText ? (numText + ' ' + headingText) : headingText;

        // Prepend any folded cross-heading so the user sees the legislative
        // grouping that introduces this section.
        var crossheading = section.getAttribute('data-akn-crossheading');
        if (crossheading) {
            return crossheading + ' — ' + base;
        }
        return base;
    };

    AknDocumentStructure.prototype.scrollTarget = function (section) {
        // Scrolling to the wrapper puts the section heading at the top of the
        // viewport; the wrapper is the outermost box for this section so it
        // is the right target.
        return section;
    };

    var INSTANCE = {
        create: function () { return new AknDocumentStructure(); },
    };

    global.AknDocumentStructure = {
        factory: function () { return INSTANCE; },
    };
})(typeof globalThis !== 'undefined' ? globalThis : self);
