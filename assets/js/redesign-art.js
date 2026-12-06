/* Keep original artwork until the replacement image has loaded. */
(function () {
  'use strict';
  document.querySelectorAll('img[data-redesign-src]').forEach(function (img) {
    var candidate = new Image();
    candidate.onload = function () { img.src = candidate.src; };
    candidate.src = img.getAttribute('data-redesign-src');
  });
})();
