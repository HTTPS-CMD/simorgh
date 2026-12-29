from rest_framework.filters import SearchFilter

from .text import normalize


class NormalizedSearchFilter(SearchFilter):
    def get_search_terms(self, request):
        return normalize(request.query_params.get(self.search_param, "")).split()
