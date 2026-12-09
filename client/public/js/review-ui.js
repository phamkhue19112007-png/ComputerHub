(() => {
  "use strict";

  const entries = document.getElementById("reviewEntries");

  const starFilter =
    document.getElementById("reviewStarFilter");

  const sortFilter =
    document.getElementById("reviewSort");

  const mediaFilter =
    document.getElementById("reviewMediaFilter");

  const result =
    document.getElementById("reviewFilterResult");

  const noMatch =
    document.getElementById("reviewNoMatch");

  const refreshButton =
    document.getElementById("reviewRefreshBtn");

  refreshButton?.addEventListener("click", () => {
    window.location.reload();
  });

  if (
    !entries ||
    !starFilter ||
    !sortFilter ||
    !mediaFilter ||
    !result ||
    !noMatch
  ) {
    return;
  }

  function applyReviewFilters() {
    const cards = Array.from(
      entries.querySelectorAll(".review")
    );

    let visibleCount = 0;

    const selectedRating = starFilter.value;
    const selectedSort = sortFilter.value;
    const requiresMedia = mediaFilter.checked;

    cards.forEach(card => {
      const rating = Number(card.dataset.rating);

      const matchesRating =
        selectedRating === "all" ||
        rating === Number(selectedRating);

      const matchesMedia =
        !requiresMedia ||
        card.dataset.media === "true";

      const visible =
        matchesRating && matchesMedia;

      card.hidden = !visible;

      if (visible) {
        visibleCount++;
      }
    });

    cards.sort((a, b) => {
      const ratingA = Number(a.dataset.rating);
      const ratingB = Number(b.dataset.rating);

      const dateA = Number(a.dataset.created);
      const dateB = Number(b.dataset.created);

      switch (selectedSort) {
        case "oldest":
          return dateA - dateB;

        case "highest":
          return ratingB - ratingA || dateB - dateA;

        case "lowest":
          return ratingA - ratingB || dateB - dateA;

        default:
          return dateB - dateA;
      }
    });

    const fragment = document.createDocumentFragment();

    cards.forEach(card => {
      fragment.appendChild(card);
    });

    entries.appendChild(fragment);

    result.textContent =
      `${visibleCount} / ${cards.length} đánh giá`;

    noMatch.hidden = visibleCount !== 0;
  }

  starFilter.addEventListener(
    "change",
    applyReviewFilters
  );

  sortFilter.addEventListener(
    "change",
    applyReviewFilters
  );

  mediaFilter.addEventListener(
    "change",
    applyReviewFilters
  );

  applyReviewFilters();
})();