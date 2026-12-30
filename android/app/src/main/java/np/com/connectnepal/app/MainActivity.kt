package np.com.connectnepal.app

import android.Manifest
import android.annotation.SuppressLint
import android.app.Dialog
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Message
import android.view.Gravity
import android.view.ViewGroup
import android.view.Window
import android.webkit.CookieManager
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import android.widget.ImageButton
import androidx.core.app.ActivityCompat
import androidx.core.content.ContextCompat
import com.getcapacitor.BridgeActivity
import com.getcapacitor.BridgeWebChromeClient

class MainActivity : BridgeActivity() {

    companion object {
        private const val REQUEST_PERMISSIONS_CODE = 1001
    }

    private var activePopupDialog: Dialog? = null
    private var activePopupWebView: WebView? = null

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        configureWebView()
        requestRuntimePermissionsIfNeeded()
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun configureWebView() {
        val webView = bridge?.webView ?: return

        val cookieManager = CookieManager.getInstance()
        cookieManager.setAcceptCookie(true)
        cookieManager.setAcceptThirdPartyCookies(webView, true)

        webView.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            databaseEnabled = true
            mediaPlaybackRequiresUserGesture = false
            allowFileAccess = true
            allowContentAccess = true
            setGeolocationEnabled(true)
            javaScriptCanOpenWindowsAutomatically = true
            setSupportMultipleWindows(true)
            mixedContentMode = WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE
        }

        // Preserve Capacitor file chooser / camera / geolocation handlers while
        // hosting OAuth popups (Firebase signInWithPopup) in a shared-session Dialog
        // so window.opener and sessionStorage stay intact instead of opening Chrome.
        val currentBridge = bridge ?: return
        webView.webChromeClient = object : BridgeWebChromeClient(currentBridge) {
            override fun onCreateWindow(
                view: WebView?,
                isDialog: Boolean,
                isUserGesture: Boolean,
                resultMsg: Message?
            ): Boolean {
                val transport = resultMsg?.obj as? WebView.WebViewTransport ?: return false
                showPopupWebView(currentBridge, transport, resultMsg)
                return true
            }

            override fun onCloseWindow(window: WebView?) {
                dismissPopupWebView()
            }
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun showPopupWebView(
        currentBridge: com.getcapacitor.Bridge,
        transport: WebView.WebViewTransport,
        resultMsg: Message
    ) {
        dismissPopupWebView()

        val popupWebView = WebView(this).apply {
            layoutParams = FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
            )
            settings.apply {
                javaScriptEnabled = true
                domStorageEnabled = true
                databaseEnabled = true
                javaScriptCanOpenWindowsAutomatically = true
                setSupportMultipleWindows(true)
                useWideViewPort = true
                loadWithOverviewMode = true
                // Remove WebView marker so Google OAuth permits sign-in inside the shared-session popup
                userAgentString = userAgentString
                    .replace("; wv", "")
                    .replace(Regex("Version/\\d+(\\.\\d+)*\\s*"), "")
            }
        }

        val cookieManager = CookieManager.getInstance()
        cookieManager.setAcceptCookie(true)
        cookieManager.setAcceptThirdPartyCookies(popupWebView, true)

        popupWebView.webChromeClient = object : BridgeWebChromeClient(currentBridge) {
            override fun onCloseWindow(window: WebView?) {
                dismissPopupWebView()
            }
        }

        popupWebView.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(
                view: WebView?,
                request: WebResourceRequest?
            ): Boolean {
                val uri = request?.url ?: return false
                val scheme = uri.scheme?.lowercase() ?: ""
                if (scheme != "http" && scheme != "https") {
                    return try {
                        startActivity(Intent(Intent.ACTION_VIEW, uri))
                        true
                    } catch (_: Exception) {
                        true
                    }
                }
                return false
            }
        }

        val container = FrameLayout(this).apply {
            setBackgroundColor(Color.WHITE)
            addView(popupWebView)
        }

        val closeSize = (40 * resources.displayMetrics.density).toInt()
        val closeMargin = (12 * resources.displayMetrics.density).toInt()
        val closeBtn = ImageButton(this).apply {
            setImageResource(android.R.drawable.ic_menu_close_clear_cancel)
            setBackgroundColor(Color.argb(180, 15, 23, 42))
            setColorFilter(Color.WHITE)
            contentDescription = "Close sign-in window"
            setOnClickListener { dismissPopupWebView() }
            layoutParams = FrameLayout.LayoutParams(closeSize, closeSize, Gravity.TOP or Gravity.END).apply {
                setMargins(closeMargin, closeMargin, closeMargin, closeMargin)
            }
        }
        container.addView(closeBtn)

        val dialog = Dialog(this, android.R.style.Theme_DeviceDefault_Light_NoActionBar).apply {
            requestWindowFeature(Window.FEATURE_NO_TITLE)
            setContentView(container)
            setCancelable(true)
            setOnDismissListener {
                val wv = activePopupWebView
                activePopupWebView = null
                activePopupDialog = null
                wv?.stopLoading()
                wv?.destroy()
                CookieManager.getInstance().flush()
            }
        }

        activePopupWebView = popupWebView
        activePopupDialog = dialog
        dialog.show()

        transport.webView = popupWebView
        resultMsg.sendToTarget()
    }

    private fun dismissPopupWebView() {
        runOnUiThread {
            val dlg = activePopupDialog
            val wv = activePopupWebView
            activePopupDialog = null
            activePopupWebView = null
            if (dlg != null && dlg.isShowing) {
                dlg.dismiss()
            }
            wv?.stopLoading()
            wv?.destroy()
            CookieManager.getInstance().flush()
        }
    }

    override fun onDestroy() {
        dismissPopupWebView()
        super.onDestroy()
    }

    private fun requestRuntimePermissionsIfNeeded() {
        val requiredPermissions = mutableListOf(
            Manifest.permission.CAMERA,
            Manifest.permission.RECORD_AUDIO,
            Manifest.permission.ACCESS_FINE_LOCATION,
            Manifest.permission.ACCESS_COARSE_LOCATION
        )

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            requiredPermissions.add(Manifest.permission.POST_NOTIFICATIONS)
            requiredPermissions.add(Manifest.permission.READ_MEDIA_IMAGES)
            requiredPermissions.add(Manifest.permission.READ_MEDIA_VIDEO)
            requiredPermissions.add(Manifest.permission.READ_MEDIA_AUDIO)
        } else {
            requiredPermissions.add(Manifest.permission.READ_EXTERNAL_STORAGE)
        }

        val missingPermissions = requiredPermissions.filter { permission ->
            ContextCompat.checkSelfPermission(this, permission) != PackageManager.PERMISSION_GRANTED
        }

        if (missingPermissions.isNotEmpty()) {
            ActivityCompat.requestPermissions(
                this,
                missingPermissions.toTypedArray(),
                REQUEST_PERMISSIONS_CODE
            )
        }
    }
}
