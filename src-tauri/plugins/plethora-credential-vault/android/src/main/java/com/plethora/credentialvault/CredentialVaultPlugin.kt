package com.plethora.credentialvault

import android.app.Activity
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.AtomicFile
import app.tauri.annotation.Command
import app.tauri.annotation.InvokeArg
import app.tauri.annotation.TauriPlugin
import app.tauri.plugin.Invoke
import app.tauri.plugin.JSObject
import app.tauri.plugin.Plugin
import java.io.File
import java.security.KeyStore
import java.security.MessageDigest
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

@InvokeArg
class CredentialArgs {
    lateinit var operation: String
    lateinit var service: String
    lateinit var account: String
    var value: String? = null
}

@TauriPlugin
class CredentialVaultPlugin(private val host: Activity) : Plugin(host) {
    private val alias = "com.plethora.app.vault.v1"

    private fun key(create: Boolean): SecretKey {
        val store = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
        (store.getKey(alias, null) as? SecretKey)?.let { return it }
        check(create)
        val generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore")
        generator.init(KeyGenParameterSpec.Builder(alias, KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
            .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
            .setKeySize(256).build())
        return generator.generateKey()
    }

    @Command
    @Synchronized
    fun access(invoke: Invoke) {
        try {
            val args = invoke.parseArgs(CredentialArgs::class.java)
            val label = "${args.service.length}:${args.service}${args.account}".toByteArray()
            val id = MessageDigest.getInstance("SHA-256").digest(label).joinToString("") { "%02x".format(it) }
            val file = AtomicFile(File(host.noBackupFilesDir, "vault-$id"))
            val result = JSObject()
            when (args.operation) {
                "get" -> {
                    val bytes = try { file.readFully() } catch (_: java.io.FileNotFoundException) { null }
                    if (bytes != null) {
                        val cipher = Cipher.getInstance("AES/GCM/NoPadding")
                        cipher.init(Cipher.DECRYPT_MODE, key(false), GCMParameterSpec(128, bytes, 0, 12))
                        cipher.updateAAD(label)
                        result.put("value", String(cipher.doFinal(bytes, 12, bytes.size - 12), Charsets.UTF_8))
                    }
                }
                "set" -> {
                    val cipher = Cipher.getInstance("AES/GCM/NoPadding")
                    cipher.init(Cipher.ENCRYPT_MODE, key(true))
                    cipher.updateAAD(label)
                    check(cipher.iv.size == 12)
                    val bytes = cipher.iv + cipher.doFinal(requireNotNull(args.value).toByteArray())
                    val stream = file.startWrite()
                    try {
                        stream.write(bytes)
                        file.finishWrite(stream)
                    } catch (e: Exception) {
                        file.failWrite(stream)
                        throw e
                    }
                    check(file.readFully().contentEquals(bytes))
                }
                "clear" -> {
                    file.delete()
                    check(!file.baseFile.exists())
                }
                else -> error("Unsupported operation")
            }
            invoke.resolve(result)
        } catch (_: Exception) {
            invoke.reject("Credential vault access failed")
        }
    }
}
