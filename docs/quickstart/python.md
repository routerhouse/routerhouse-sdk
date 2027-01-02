# Quickstart: Python

```sh
pip install "git+https://github.com/routerhouse/routerhouse-sdk#subdirectory=clients/python"
```

```python
from routerhouse import RouterHouse, RouterHouseError

rh = RouterHouse()  # RouterHouse(api_key="<Railhaus key>")
q = rh.get_quote(chain_id=8453, input_token="0x0000000000000000000000000000000000000000",
                 output_token="0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913", amount=10**16)
for v in q["venues"]:
    print(">" if v["chosen"] else " ", v["name"], v["outAmount"])

order = rh.get_order(chain_id=8453, input_token="0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913",
                     output_token="0x0000000000000000000000000000000000000000", amount=5_000_000, taker="0xYourWallet")
print(order["approvals"], order["transaction"])  # sign these with your own wallet stack
```

The client is not on PyPI: a package named `routerhouse` there would not be ours. Standard library only (Python 3.9+). Errors raise `RouterHouseError` (`.code`, `.status`, `.retry_after`, `.retryable`).
Generated from the OpenAPI spec.
