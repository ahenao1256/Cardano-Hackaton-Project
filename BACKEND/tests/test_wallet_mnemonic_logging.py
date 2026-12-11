import unittest
from contextlib import redirect_stdout
from io import StringIO
from unittest.mock import MagicMock, patch

from pycardano import (
    HDWallet,
    PaymentExtendedSigningKey,
    PaymentExtendedVerificationKey,
    VerificationKeyHash,
)

from BACKEND.models.cardano_wallet import create_agent_wallet
from BACKEND.settings import settings


class WalletMnemonicLoggingTests(unittest.TestCase):
    def test_ephemeral_mnemonic_is_not_printed(self) -> None:
        mnemonic = "secret mnemonic that must never appear in logs"
        root_wallet = MagicMock()
        payment_verification_key = MagicMock()
        payment_verification_key.hash.return_value = VerificationKeyHash(b"\x42" * 28)
        output = StringIO()

        with (
            patch.object(settings, "agent_mnemonic", ""),
            patch.object(HDWallet, "generate_mnemonic", return_value=mnemonic),
            patch.object(HDWallet, "from_mnemonic", return_value=root_wallet),
            patch.object(
                PaymentExtendedSigningKey,
                "from_hdwallet",
                return_value=MagicMock(),
            ),
            patch.object(
                PaymentExtendedVerificationKey,
                "from_signing_key",
                return_value=payment_verification_key,
            ),
            redirect_stdout(output),
        ):
            wallet_info = create_agent_wallet()

        self.assertNotIn(mnemonic, output.getvalue())
        self.assertIn(
            "AGENT_MNEMONIC is unset; using ephemeral in-memory wallet",
            output.getvalue(),
        )
        self.assertEqual(
            wallet_info.pub_key_hash,
            VerificationKeyHash(b"\x42" * 28).payload.hex(),
        )


if __name__ == "__main__":
    unittest.main()
