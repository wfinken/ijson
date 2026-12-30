/** Documents that between them use every kind of type and most ways a name can go wrong. */
export const SAMPLES = {
    everything: `{
  "id": 1, "big": 9007199254740993, "huge": 123456789012345678901234567890, "score": 1.0, "name": "a", "ok": true,
  "none": null, "maybe": [1, null], "tags": ["x"], "mixed": [1, "a", {"q": 1}], "empty": [], "blank": {},
  "home_address": {"zip-code": "1", "lines": ["a"]},
  "items": [{"a": 1, "price": 1}, {"a": 2, "price": 2.5, "b": "x", "extra": {"deep": [[1.5]]}}, {"a": null, "price": 3, "extra": null}],
  "byDay": {"2024-01-01": {"n": 1}, "2024-01-02": {"n": 2, "note": "hi"}},
  "counts": {"1": 1, "2": 2}, "grid": [[{"x": 1}]], "bad": null
}`,
    names: `{
  "class": 1, "type": "t", "self": 1, "123": 1, "": 1, "user id": 1, "userId": 2, "user-id": 3, "$ref": "r", "a$b": "c",
  "quo\\"te": 1, "back\\\\slash": 1, "back\\\\u0041": 1, "ctrl\\u0001\\b": 1, "名前": "n", "é": 1, "in": 1, "default": 1, "hashCode": 1, "toString": 1,
  "Names": 1, "string": {"object": {"list": {"error": 1}}}, "int": 5, "str": "s", "schema": 1, "model_name": "m", "json": 1,
  "None": 1, "from": 1, "-": 1, "getClass": 1, "URL": "u", "__private": 1, "try": 1, "crate": 1, "init": 1, "e": 1
}`,
    shared: `[
  {"billing": {"address": {"street": "a"}}, "shipping": {"address": {"street": "b"}}, "other": {"address": {"zip": 1}}},
  {"billing": {"address": {"street": "a"}}, "shipping": null, "categories": [{"id": 1}], "boxes": [{"w": 1}]}
]`,
};
