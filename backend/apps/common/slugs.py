from django.utils.text import slugify


def unique_slug(model, name, instance=None):
    base = slugify(name, allow_unicode=True)[:90] or "item"
    slug, n = base, 2
    qs = model.objects.exclude(pk=instance.pk) if instance and instance.pk else model.objects
    while qs.filter(slug=slug).exists():
        slug, n = f"{base}-{n}", n + 1
    return slug


class SlugOnCreateMixin:
    """Serializer mixin: the slug is generated once and stays stable so public links do not break."""

    def create(self, validated_data):
        validated_data["slug"] = unique_slug(self.Meta.model, validated_data["name"])
        return super().create(validated_data)
