from pycardano import (
    Address,
    HDWallet,
    Network,
    PaymentExtendedSigningKey,
    PaymentExtendedVerificationKey,
)

from BACKEND.schemas.vault_schemas import AgentWalletInfo
from BACKEND.settings import settings


def create_agent_wallet() -> AgentWalletInfo:
    mnemonic = settings.agent_mnemonic.strip()
    if not mnemonic:
        mnemonic = HDWallet.generate_mnemonic()
        print(
            "AGENT_MNEMONIC is unset. Temporary agent wallet mnemonic "
            f"(save it securely if you need to reuse this wallet): {mnemonic}"
        )

    root_wallet = HDWallet.from_mnemonic(mnemonic)
    payment_wallet = root_wallet.derive_from_path("m/1852'/1815'/0'/0/0")
    payment_signing_key = PaymentExtendedSigningKey.from_hdwallet(payment_wallet)
    payment_verification_key = PaymentExtendedVerificationKey.from_signing_key(
        payment_signing_key
    )
    payment_key_hash = payment_verification_key.hash()
    address = Address(
        payment_part=payment_key_hash,
        network=Network.TESTNET,
    )

    return AgentWalletInfo(
        address=str(address),
        pub_key_hash=payment_key_hash.payload.hex(),
        network=settings.cardano_network,
    )


agent_wallet_info = create_agent_wallet()
